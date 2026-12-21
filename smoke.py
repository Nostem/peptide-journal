from pathlib import Path
import tempfile, json
from playwright.sync_api import sync_playwright

out = Path("qa")
out.mkdir(exist_ok=True)
root = Path("dist/peptide-journal")
with sync_playwright() as p:
    for engine, width in [(p.webkit, 390), (p.webkit, 320), (p.chromium, 430)]:
        b = engine.launch()
        page = b.new_page(
            viewport={"width": width, "height": 844},
            is_mobile=True,
            has_touch=True,
            device_scale_factor=1,
        )
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        requests = []
        page.on("request", lambda request: requests.append(request.url))
        page.route("**/*", lambda r: r.abort())
        page.set_default_timeout(10000)
        with tempfile.TemporaryDirectory(prefix="journal-") as tmp:
            base = Path(tmp)
            print(engine.name, width, "isolated test vault", tmp, flush=True)

            calls = []

            def disk(op, name="", data=""):
                calls.append(op)
                f = base / name
                assert f.resolve().is_relative_to(base)
                if op == "list":
                    return [str(x.relative_to(base)) for x in base.rglob("*.md")]
                if op == "folder":
                    f.mkdir(parents=True, exist_ok=True)
                if op == "read":
                    return f.read_text()
                if op in ("new", "edit"):
                    with f.open("x" if op == "new" else "w") as handle:
                        handle.write(data)

            page.expose_function("disk", disk)

            def boot():
                page.goto("about:blank")
                page.set_content(
                    '<meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}#app{height:100dvh}</style><div id="app"></div>'
                )
                if (root / "main.js").exists():
                    page.add_style_tag(path=str(root / "styles.css"))
                    page.add_script_tag(
                        content="""window.module={exports:{}};window.require=()=>({Plugin:class{}, ItemView:class{}, Notice:class{}});"""
                    )
                    page.add_script_tag(path=str(root / "main.js"))
                    page.evaluate(
                        """async()=>{let files=(await disk('list')).map(path=>({path}));let v={getMarkdownFiles:()=>files,getAbstractFileByPath:path=>files.find(f=>f.path===path)|| (files.some(f=>f.path.startsWith(path+'/'))?{path}:null),read:f=>disk('read',f.path),createFolder:path=>disk('folder',path),create:async(path,str)=>{await disk('new',path,str);files.push({path})},process:async(f,fn)=>disk('edit',f.path,fn(await disk('read',f.path)))};let pl=new module.exports();pl.app={vault:v};window.session=pl.openJournal(document.querySelector('#app'))}"""
                    )
                page.get_by_role("button", name="Today", exact=True).wait_for()

            def tap(name):
                page.get_by_role("button", name=name, exact=True).first.tap()
                # Dose saves and voids ignore navigation until Today has reloaded.
                if name in ("Confirm logged dose", "Confirm void"):
                    page.get_by_role("heading", name="Today", exact=True).wait_for()

            def fill(k, v):
                page.locator('[name="' + k + '"]').fill(v)

            def sel(k, v):
                page.locator('[name="' + k + '"]').select_option(label=v)

            def see(t):
                try:
                    page.get_by_text(t, exact=False).first.wait_for()
                except Exception:
                    print(
                        "Missing",
                        t,
                        "DOM:",
                        page.locator("body").inner_text(),
                        "Errors:",
                        errors,
                        "Files:",
                        disk("list"),
                    )
                    raise

            def snap(k):
                assert page.evaluate(
                    """()=>[...document.querySelectorAll('#app,.pj,.pj-body,.pj-nav')].every(e=>e.scrollWidth<=e.clientWidth+1)"""
                ), k
                page.screenshot(path=str(out / f"{width}-{k}.png"))

            def check_feedback(key, keyboard=False):
                summary = page.locator("summary").filter(has_text="Help & Feedback")
                assert summary.count() == 1, "Missing Help & Feedback"
                before = calls.copy()
                if keyboard:
                    summary.press("Enter")
                else:
                    summary.tap()
                panel = page.locator("details[open]").filter(has=summary)
                repo = "https://github.com/Nostem/peptide-journal"
                email = "peptide-journal@agentmail.to"
                expected = {
                    "Report a bug": repo + "/issues/new?template=bug.yml",
                    "Suggest a feature": repo + "/issues/new?template=feature.yml",
                    "Send private feedback": "mailto:" + email,
                    "Star on GitHub": repo,
                    "Support development": "https://ko-fi.com/nostem",
                }
                text = panel.inner_text()
                assert "public" in text and "health" in text
                address = panel.get_by_role("textbox", name="Feedback email address")
                assert address.count() == 1, "No keyboard-accessible email fallback"
                assert "copy" in text.lower() and address.input_value() == email
                address.focus()
                assert address.evaluate("""a => a.readOnly && document.activeElement === a &&
                    a.selectionStart === 0 && a.selectionEnd === a.value.length""")
                assert panel.get_by_role("link").count() == len(expected)
                # Capture the user-initiated handoff without launching external apps.
                panel.evaluate("""p => {window.destinations = []; p.addEventListener('click', e => {
                    const link = e.target.closest('a');
                    if (link) { e.preventDefault(); destinations.push(link.href); }
                })}""")
                for label, url in expected.items():
                    link = panel.get_by_role("link", name=label, exact=True)
                    assert link.evaluate("""a => {
                        a.scrollIntoView({block:'center'});
                        const r = a.getBoundingClientRect();
                        return a.relList.contains('noreferrer') && r.height >= 44 && r.width >= 44 &&
                            a.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
                    }"""), label
                    if keyboard:
                        link.press("Enter")
                    else:
                        link.tap()
                    assert page.evaluate("destinations.at(-1)") == url
                snap(key)
                summary.press("Enter")
                assert not panel.count()
                assert calls == before and not requests, (calls, requests)

            boot()
            see("Add peptide")
            check_feedback("feedback-light", keyboard=True)
            snap("empty")
            # The desktop shell keeps the panel footer, even at narrow widths.
            assert page.evaluate(
                "() => document.querySelector('.pj-nav').getBoundingClientRect().bottom >= innerHeight-1"
            )
            # Host overlay scaled from the reported iPhone screenshot. Test actual hit targets.
            page.evaluate("""() => {
                document.body.classList.add('is-mobile','is-phone','theme-dark');
                document.body.style.setProperty('--safe-area-inset-bottom','32px');
                const dock=document.createElement('div');dock.id='host-dock';
                dock.style.cssText='position:fixed;z-index:9999;bottom:32px;left:9%;width:82%;height:52px;border-radius:32px;background:#323944;color:white;text-align:center;font:16px/52px system-ui';
                dock.textContent='Obsidian dock · test overlay';document.body.appendChild(dock);
                document.querySelector('#app').style.height='calc(100dvh - 100px)';
                document.body.style.paddingTop='100px';document.body.style.background='#272f3c';
            }""")

            def check_targets():
                blocked = page.evaluate("""() => [...document.querySelectorAll('.pj-nav button')].filter(b=>{
                    const r=b.getBoundingClientRect();return !b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)) || r.height<44;
                }).map(b=>b.innerText)""")
                assert not blocked, ("Obsidian covers", blocked)
                assert page.evaluate(
                    "() => document.querySelector('.pj-nav').getBoundingClientRect().bottom <= document.querySelector('.pj-body').getBoundingClientRect().top + 1"
                )

            snap("dock")
            check_targets()
            for size in [(844, 390), (width, 844)]:
                page.set_viewport_size({"width": size[0], "height": size[1]})
                check_targets()
            print(
                "PASS: desktop footer; all five mobile tab targets clear in portrait and landscape"
            )
            tap("Add peptide")
            fill("name", "Sample A")
            fill("plan", "Label reference")
            tap("Save peptide")
            tap("Add vial / pen")
            sel("form", "Powder vial")
            fill("qty", "3")
            see("Vial 01 – Vial 03")
            fill("total", "4")
            fill("lot", "DEMO")
            fill("notes", "Example only")
            assert not page.locator("[name=mixed]").is_visible()
            snap("batch")
            page.locator(".pj-body").evaluate("(e)=>e.scrollTop=e.scrollHeight")
            assert page.evaluate(
                "() => document.querySelector('.pj-wrap .pj-main').getBoundingClientRect().bottom <= document.getElementById('host-dock').getBoundingClientRect().top-8"
            ), "Container save behind dock"
            check_targets()
            tap("Add 3 vials")
            see("Vial 03")
            see("Unopened")
            see("4 mg")
            assert (
                page.get_by_role("button", name="Reconstitute", exact=True).count() == 3
            )
            assert page.locator(".pj-stock-art").count() == 3
            assert len(disk("list")) == 4
            tap("Today")
            see("View supply")
            check_feedback("feedback-dark")
            assert not page.get_by_role("button", name="Log dose", exact=True).count()
            tap("View supply")
            tap("Reconstitute")
            see("Vial 01")
            assert page.locator("[name=mixed]").input_value() == page.evaluate(
                "()=>{const now=new Date();return new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,10)}"
            ), "preparation date suggestion missing"
            fill("mixed", "2024-01-01")
            fill("strength", "2")
            tap("Save reconstitution")
            see("In use")
            see("2 mg/mL")
            assert (
                page.get_by_role("button", name="Reconstitute", exact=True).count() == 2
            )
            assert len(disk("list")) == 4
            records = [
                (base / f).read_text()
                for f in disk("list")
                if 'pj_kind: "vial"' in (base / f).read_text()
            ]
            assert len(records) == 3 and all(
                'pj_lot: "DEMO"' in t and "Example only" in t for t in records
            )
            assert sum("2024-01-01" in t for t in records) == 1
            assert all("pj_qty:" not in t for t in records)
            snap("stock")
            # A partially visible row at the scroll edge must become fully accessible.
            for action in page.locator(".pj-stock-item button").all():
                action.evaluate("e=>e.scrollIntoView({block:'center'})")
                assert action.evaluate(
                    """e=>{const r=e.getBoundingClientRect();return r.height>=44 && r.bottom<document.querySelector('#host-dock').getBoundingClientRect().top && e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))}"""
                ), "Supply action blocked by dock"
            snap("stock-scrolled")
            tap("Today")
            tap("Log dose")
            assert page.locator("[name=vial] option").count() == 1
            fill("amount", "500")
            sel("unit", "mcg")
            tap("Left thigh")
            snap("site")
            tap("Review dose")
            see("500 mcg")
            tap("Confirm logged dose")
            see("Left thigh")
            tap("Supply")
            see("3.5 mg")
            tap("Today")
            tap("Check in")
            fill("weight", "178.2")
            fill("notes", "<img src=x>")
            tap("Save check-in")
            see("178.2")
            snap("home")
            boot()
            see("178.2")
            tap("Trends")
            see("178.2")
            tap("Visit summary")
            see("500 mcg")
            see("<img src=x>")
            assert not page.locator("img").count()
            tap("History")
            tap("Edit dose")
            fill("amount", "750")
            tap("Review dose")
            tap("Confirm logged dose")
            tap("Supply")
            see("3.25 mg")
            snap("partial")
            if width == 390:
                # Capture documentation from the temporary vault, never a live account.
                page.set_viewport_size({"width": 390, "height": 1200})
                page.evaluate("document.body.classList.add('is-mobile','is-phone')")
                bottom = page.locator(".pj-stock-actions").last.evaluate(
                    "e => Math.ceil(e.getBoundingClientRect().bottom)"
                )
                assert 0 < bottom < 1150
                page.screenshot(
                    path=str(out / "390-supply-demo.png"),
                    clip={"x": 0, "y": 0, "width": 390, "height": bottom + 12},
                )
                page.evaluate("document.body.classList.remove('is-mobile','is-phone')")
                page.set_viewport_size({"width": 390, "height": 844})
            assert (
                page.locator(".pj-stock-art").first.get_attribute("data-fill")
                == "0.8125"
            )
            calls.clear()
            tap("Calculate")
            see("Reconstitution")
            assert not calls, calls
            assert not page.locator("[name=source]").count()
            assert not page.locator("[name=basis],[name=added]").count(), (
                "extra confirmation or diluent still present"
            )
            assert (
                "Pharmacy or label confirmation"
                not in page.locator(".pj-calculator").inner_text()
            )
            page.evaluate("document.body.classList.add('is-mobile','is-phone')")
            fill("total", "4")
            fill("final", "2")
            fill("amount", "500")
            sel("unit", "mcg")
            assert not page.locator(
                ".pj-mark-label,.pj-mark,.pj-feedback,.pj-concentration"
            ).count()

            def expect_mark(n):
                assert (
                    page.locator(".pj-output .pj-mark-label").inner_text()
                    == f"{n} U-100 syringe units"
                )
                assert page.locator(".pj-output > *").count() == 2
                assert page.locator(".pj-output svg .pj-mark").count() == 1
                assert not page.locator(
                    ".pj-output .pj-value,.pj-calc-detail,.pj-output .pj-hint"
                ).count()
                assert "mL" not in page.locator(".pj-output").inner_text()

            sel("capacity", "100 units · 1 mL")
            sel("step", "1 unit")
            expect_mark("25")
            assert page.locator(".pj-mark").count() == 1
            assert page.locator(".pj-graduation").count() == 101
            page.locator(".pj-drawing").scroll_into_view_if_needed()
            snap("math")
            page.evaluate(
                "document.body.classList.add('is-mobile','is-phone','theme-dark')"
            )
            page.locator(".pj-drawing").scroll_into_view_if_needed()
            snap("mobile-calculator")
            fill("final", "0")
            see("positive")
            assert not page.locator(".pj-mark,.pj-liquid,.pj-mark-label").count()
            fill("final", "")
            assert not page.locator(".pj-mark,.pj-liquid,.pj-mark-label").count()
            fill("final", "2")
            expect_mark("25")
            sel("unit", "mg")
            assert not page.locator("[name=amount]").input_value(), (
                "changing selected mass unit should require re-entry"
            )
            assert not page.locator(".pj-mark").count()
            sel("unit", "mcg")
            fill("amount", "500")
            expect_mark("25")
            sel("step", "2 units")
            see("Between printed marks")
            assert not page.locator(".pj-mark").count()
            sel("capacity", "30 units · 0.3 mL")
            assert page.locator("[name=step]").input_value() == ""
            sel("step", "0.5 unit")
            fill("amount", "510")
            expect_mark("25.5")
            assert page.locator(".pj-graduation").count() == 61
            fill("amount", "610")
            see("exceeds this barrel")
            assert not page.locator(".pj-mark").count()
            tap("Reset")
            assert page.locator("[name=total]").input_value() == ""
            tap("5 mg")
            tap("2 mL")
            assert page.locator("[name=final]").input_value() == "2"
            assert not page.locator(".pj-mark-label").count()
            tap("Prepared")
            assert not page.locator("[name=added]").count()
            assert page.locator("[name=strength]").input_value() == ""
            fill("amount", "500")
            sel("unit", "mcg")
            fill("strength", "2")
            sel("capacity", "50 units · 0.5 mL")
            sel("step", "1 unit")
            expect_mark("25")
            fill("strength", "0")
            see("positive")
            assert page.locator(".pj-output .pj-warn").count() == 1, (
                "invalid inputs must render as warnings"
            )
            assert not page.locator(".pj-mark,.pj-mark-label").count()
            assert not calls, calls
            tap("Today")
            page.evaluate("document.body.classList.add('theme-dark')")
            snap("dark")
            assert len(disk("list")) == 6
            assert not errors, errors
            tap("Check in")
            fill("weight", "177.1")
            fill(
                "at",
                page.evaluate(
                    "()=>new Date(Date.now()-86400000).toISOString().slice(0,16)"
                ),
            )
            page.locator("summary", has_text="Glucose").tap()
            fill("a1c", "5.2")
            tap("Save check-in")
            see("177.1")
            tap("Trends")
            see("2 readings")
            assert page.locator(".pj-trace").count() == 1
            snap("trend")
            tap("History")
            see("5.2")
            tap("Edit dose")
            tap("Void this log")
            tap("Confirm void")
            tap("Supply")
            see("4 mg of 4 mg")
            tap("History")
            see("Voided")
            tap("Today")
            tap("Check in")
            fill("weight", "181")
            changed = next(base.rglob("*.md"))
            original = changed.read_text()
            changed.write_text(original + "external")
            tap("Save check-in")
            see("sync conflict")
            assert changed.read_text() == original + "external"
            changed.write_text(original)
            plan_file = next(
                f for f in base.rglob("*.md") if "Label reference" in f.read_text()
            )
            plan_file.write_text(
                plan_file.read_text().replace("Label reference", "Revised plan")
            )
            tap("Save check-in")
            see("181")
            see("Revised plan")
            tap("Supply")
            tap("Edit plan")
            fill("notes", "Local draft")
            plan_file.write_text(
                plan_file.read_text().replace("Revised plan", "Remote plan")
            )
            tap("Save peptide")
            see("unsaved draft")
            assert page.locator("[name=notes]").input_value() == "Local draft"
            assert "Remote plan" in plan_file.read_text()
            assert len(disk("list")) == 8
            deferred = page.evaluate("""async()=>{
              const pl=new module.exports();let reached=false,startedIndependent=false;
              const leaf={isDeferred:true,view:{},async loadIfDeferred(){
                startedIndependent=pl.calculatorLeaves.delete(this);
                this.view={journal:{quick(a){reached=a==='calc'}}};this.isDeferred=false;
              }};
              pl.app={workspace:{getLeavesOfType:()=>[leaf],async revealLeaf(){}}};
              await pl.activate('calc');return [reached,startedIndependent];
            }""")
            assert deferred == [True, True], (
                "deferred calculator leaf must initialize independently"
            )
            boot()
            tap("Supply")
            see("Vial 03")
            tap("Add vial / pen")
            sel("form", "Powder vial")
            see("Vial 04")
            tap("Cancel")
            tap("Discard")
            tap("Add vial / pen")
            sel("form", "Single-dose pen")
            fill("qty", "2")
            fill("total", "3")
            tap("Add 2 pens")
            see("Pen 02")
            tap("Today")
            tap("Log dose")
            sel("vial", "Sample A · Pen 01")
            fill("amount", "3")
            sel("unit", "mg")
            tap("Review dose")
            tap("Confirm logged dose")
            see("Pen 01")
            tap("Supply")
            see("Depleted")
            archive = page.locator("details.pj-archive").filter(has_text="Depleted")
            assert not archive.evaluate("e=>e.open")
            archive.locator("summary").tap()
            see("Pen 01")
            page.locator(".pj-stock-item").filter(has_text="Pen 02").get_by_role(
                "button", name="Edit", exact=True
            ).tap()
            sel("closed", "Yes")
            tap("Save vial / pen")
            see("Discarded")
            page.locator("details.pj-archive").filter(has_text="Discarded").locator(
                "summary"
            ).tap()
            see("Pen 02")
            tap("Add vial / pen")
            sel("form", "Single-dose pen")
            see("Pen 03")
            fill("qty", "01")
            assert page.locator("[name=tag]").is_visible(), (
                "a single item must retain its custom name field"
            )
            fill("tag", "Custom label")
            fill("total", "1")
            tap("Save vial / pen")
            see("Custom label")
            assert (
                page.locator(".pj-stock-item")
                .filter(has_text="Custom label")
                .locator(".pj-stock-art")
                .count()
                == 1
            )
            page.locator(".pj-stock-item").filter(
                has_text="Custom label"
            ).scroll_into_view_if_needed()
            snap("pen")
            assert len(disk("list")) == 12
            print(
                "PASS: 3 powder vials, one reconstitution, independent balance, 2 pens, depletion, discard and custom label"
            )
            plan_file.write_text("malformed")
            boot()
            see("Check your journal")
            check_feedback("feedback-error")
            print("PASS: five static links, keyboard, touch, no requests or vault access")
            calls.clear()
            tap("Calculate")
            see("Reconstitution")
            assert not calls
            tap("Today")
            see("Check your journal")
            assert not errors, errors
            page.evaluate(
                "() => {session.close();const pl=new module.exports();pl.app={vault:{getMarkdownFiles(){throw Error('record access forbidden')}}};window.session=pl.openJournal(document.querySelector('#app'),true)}"
            )
            see("Reconstitution")
            tap("Prepared")
            fill("strength", "3")
            fill("amount", "0.3")
            sel("unit", "mg")
            sel("capacity", "50 units · 0.5 mL")
            sel("step", "1 unit")
            expect_mark("10")
            assert not errors, errors
            print(
                "PASS: touch, reload, site, edit, inventory, trend, report, unit check, no overflow or page errors"
            )
        b.close()
