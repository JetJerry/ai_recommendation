import re

def main():
    with open('app/static/css/app_original.css', 'r', encoding='utf-16') as f:
        css = f.read()

    # 1. Replace :root block with Dark Obsidian & Electric Lime variables
    old_root = re.search(r':root\s*\{[^}]+\}', css).group(0)
    new_root = ''':root {
  --bg: #090a0f;
  --surface: #12141c;
  --surface-soft: #181b26;
  --surface-hover: #1e2232;
  --text: #f3f4f6;
  --ink: #f3f4f6;
  --muted: #94a3b8;
  --line: rgba(255, 255, 255, 0.08);
  --primary: #d4ff32;
  --primary-dark: #b8e610;
  --blue: #38bdf8;
  --purple: #a855f7;
  --success: #d4ff32;
  --warning: #facc15;
  --danger: #f43f5e;
  --mesh: linear-gradient(135deg, #d4ff32 0%, #a3e635 100%);
  --mesh-soft: rgba(212, 255, 50, 0.08);
  --shadow-sm: 0 2px 8px rgba(0, 0, 0, 0.6);
  --shadow: 0 18px 48px rgba(0, 0, 0, 0.85);
  --font: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Inter", "Helvetica Neue", Arial, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}'''
    css = css.replace(old_root, new_root)

    # 2. Body styling
    css = re.sub(r'body\s*\{[^}]+\}', '''body {
  margin: 0;
  background-color: var(--bg);
  background-image: 
    radial-gradient(ellipse at 50% -20%, rgba(212, 255, 50, 0.04) 0%, transparent 50%),
    radial-gradient(ellipse at 85% 15%, rgba(56, 189, 248, 0.03) 0%, transparent 45%);
  background-attachment: fixed;
  color: var(--text);
  font-family: var(--font);
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
  color-scheme: dark;
}''', css)

    # 3. Header styling
    css = css.replace('background: rgba(255,255,255,.92); backdrop-filter: blur(18px);', 'background: rgba(9, 10, 15, 0.88); backdrop-filter: blur(18px);')
    css = css.replace('border-bottom: 1px solid rgba(225,229,238,.88);', 'border-bottom: 1px solid var(--line);')

    css = css.replace('.brand-symbol { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 11px; background: var(--mesh); color: #fff; font-size: 1rem; font-weight: 800; box-shadow: 0 7px 18px rgba(98,88,223,.25); }',
                      '.brand-symbol { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 11px; background: var(--surface); border: 1px solid var(--line); color: var(--primary); font-family: var(--font-mono); font-size: 1.1rem; font-weight: 800; box-shadow: 0 0 12px rgba(212,255,50,0.18); }')

    css = css.replace('.brand-copy strong { font-size: 1rem; font-weight: 750; letter-spacing: -.02em; }',
                      '.brand-copy strong { font-size: 1rem; font-weight: 750; letter-spacing: -.02em; color: #fff; }')

    css = css.replace('.brand-copy small { margin-top: 4px; color: #747b91; font-size: .58rem; font-weight: 600; letter-spacing: .035em; }',
                      '.brand-copy small { margin-top: 4px; color: var(--primary); font-family: var(--font-mono); font-size: .65rem; font-weight: 600; letter-spacing: .05em; }')

    css = css.replace('.main-nav a { padding: 9px 10px; border-radius: 8px; color: #525a70; font-size: .76rem; font-weight: 600; white-space: nowrap; }',
                      '.main-nav a { padding: 9px 10px; border-radius: 8px; color: var(--muted); font-size: .76rem; font-weight: 600; white-space: nowrap; }')

    css = css.replace('.main-nav a:hover { background: #f0f2f8; color: var(--primary-dark); }',
                      '.main-nav a:hover { background: var(--surface-soft); color: #fff; }')

    css = css.replace('.user-avatar { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: #e7e6ff; color: var(--primary-dark); font-size: .76rem; font-weight: 800; }',
                      '.user-avatar { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: var(--surface-soft); border: 1px solid var(--line); color: var(--primary); font-family: var(--font-mono); font-size: .76rem; font-weight: 800; }')

    css = css.replace('.text-link { color: #444b61; font-size: .77rem; font-weight: 650; }',
                      '.text-link { color: var(--muted); font-size: .77rem; font-weight: 650; }')

    # 4. Buttons (Solid electric lime with dark text, just like Approve in the screenshot!)
    css = re.sub(r'(\.button\s*\{[^}]+background:\s*var\(--mesh\);[^}]+)color:\s*#fff;', r'\1color: #090a0f;', css)
    css = re.sub(r'(\.button\s*\{[^}]+)box-shadow:\s*0 8px 20px rgba\(83,70,210,\.20\);', r'\1box-shadow: 0 4px 18px rgba(212,255,50,0.25); font-weight: 750;', css)
    css = re.sub(r'(\.button:hover\s*\{[^}]+)box-shadow:\s*0 11px 24px rgba\(83,70,210,\.27\);', r'\1box-shadow: 0 6px 24px rgba(212,255,50,0.35);', css)

    css = css.replace('.button-quiet { border: 1px solid var(--line); background: #fff; color: #454c61; box-shadow: none; }',
                      '.button-quiet { border: 1px solid var(--line); background: var(--surface); color: var(--text); box-shadow: none; }')
    css = css.replace('.button-quiet:hover { background: #f3f5fa; color: #222735; }',
                      '.button-quiet:hover { background: var(--surface-soft); color: #fff; border-color: rgba(255,255,255,0.2); }')

    # 5. Headings & Discovery search
    css = css.replace('.hero-copy h1,.catalog-heading h2,.product-story h1,.auth-intro h1,.settings-intro h1,.admin-page h1 { margin: 20px 0; font-weight: 720; line-height: 1.06; letter-spacing: -.045em; }',
                      '.hero-copy h1,.catalog-heading h2,.product-story h1,.auth-intro h1,.settings-intro h1,.admin-page h1 { margin: 20px 0; font-weight: 720; line-height: 1.06; letter-spacing: -.045em; color: #fff; }')

    css = css.replace('.discovery-search { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 8px; max-width: 680px; margin-top: 30px; padding: 6px; border: 1px solid #d7dbe6; border-radius: 13px; background: var(--surface); box-shadow: var(--shadow-sm); }',
                      '.discovery-search { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 8px; max-width: 680px; margin-top: 30px; padding: 6px; border: 1px solid var(--line); border-radius: 13px; background: var(--surface); box-shadow: var(--shadow-sm); }')

    css = css.replace('.discovery-search button { min-width: 105px; height: 44px; padding: 0 18px; border: 0; border-radius: 9px; background: var(--mesh); color: #fff; font-size: .8rem; font-weight: 700; cursor: pointer; box-shadow: 0 6px 16px rgba(83,70,210,.25); }',
                      '.discovery-search button { min-width: 105px; height: 44px; padding: 0 18px; border: 0; border-radius: 9px; background: var(--mesh); color: #090a0f; font-size: .8rem; font-weight: 750; cursor: pointer; box-shadow: 0 4px 15px rgba(212,255,50,.25); }')

    css = css.replace('.hero-facts strong { display: block; color: #30364c; font-size: .84rem; }',
                      '.hero-facts strong { display: block; color: #fff; font-family: var(--font-mono); font-size: .88rem; }')

    # 6. Course poster dark tones
    css = css.replace('.tone-coral .course-poster,.product-poster.tone-coral { background: linear-gradient(145deg,#355ee7,#684edb 58%,#8f45cf); }',
                      '.tone-coral .course-poster,.product-poster.tone-coral { background: linear-gradient(145deg,#1f142b,#2b193d); border-bottom: 1px solid rgba(244,63,94,0.3); }')
    css = css.replace('.tone-citrus .course-poster { background: linear-gradient(145deg,#6848d8,#8d48d3); }',
                      '.tone-citrus .course-poster { background: linear-gradient(145deg,#1c1e10,#292d13); border-bottom: 1px solid rgba(212,255,50,0.3); }')
    css = css.replace('.tone-sky .course-poster { background: linear-gradient(145deg,#236fcf,#4d8ee9); }',
                      '.tone-sky .course-poster { background: linear-gradient(145deg,#0e1828,#14263f); border-bottom: 1px solid rgba(56,189,248,0.3); }')
    css = css.replace('.tone-mint .course-poster { background: linear-gradient(145deg,#394bb7,#5b63db); }',
                      '.tone-mint .course-poster { background: linear-gradient(145deg,#0c1c17,#122c24); border-bottom: 1px solid rgba(16,185,129,0.3); }')
    css = css.replace('.tone-sand .course-poster { background: linear-gradient(145deg,#f0efff,#e2e7ff); color: #313866; }',
                      '.tone-sand .course-poster { background: linear-gradient(145deg,#1c1913,#292318); color: #fff; border-bottom: 1px solid rgba(245,158,11,0.3); }')
    css = css.replace('.tone-sand .poster-number { color:#656d94; }', '.tone-sand .poster-number { color: rgba(255,255,255,0.7); }')
    css = css.replace('.tone-sand .poster-category { border-color:#aab0cb; }', '.tone-sand .poster-category { border-color: rgba(212,255,50,0.4); color: var(--primary); }')
    css = css.replace('.tone-sand .poster-glyph { border-color:#b4bad0; }', '.tone-sand .poster-glyph { border-color: rgba(255,255,255,0.15); }')
    css = css.replace('.tone-sand .poster-glyph i { background:#666ed1; }', '.tone-sand .poster-glyph i { background: var(--primary); }')

    # Course copy & bottom
    css = css.replace('.course-copy h3 { margin: 10px 0 11px; font-size: 1.35rem; font-weight: 700; line-height: 1.25; letter-spacing: -.03em; }',
                      '.course-copy h3 { margin: 10px 0 11px; font-size: 1.35rem; font-weight: 700; line-height: 1.25; letter-spacing: -.03em; color: #fff; }')
    css = css.replace('.course-meta { display: flex; justify-content: space-between; color: #7f869a; font-size: .64rem; }',
                      '.course-meta { display: flex; justify-content: space-between; color: var(--muted); font-family: var(--font-mono); font-size: .68rem; }')
    css = css.replace('.course-bottom strong { font-size: 1.25rem; font-weight: 750; }',
                      '.course-bottom strong { font-size: 1.25rem; font-weight: 800; color: var(--primary); font-family: var(--font-mono); }')
    css = css.replace('.course-bottom b { color: #5a6279; font-size: .69rem; font-weight: 700; }',
                      '.course-bottom b { color: var(--muted); font-size: .69rem; font-weight: 700; }')
    css = css.replace('.course-card:hover .course-bottom b { color: var(--primary); }',
                      '.course-card:hover .course-bottom b { color: var(--primary); }')

    # Category rail
    css = css.replace('.category-tab { padding: 9px 15px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: #565d73; font-size: .74rem; font-weight: 650; white-space: nowrap; }',
                      '.category-tab { padding: 9px 15px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--muted); font-size: .74rem; font-weight: 650; white-space: nowrap; }')
    css = css.replace('.category-tab.active { border-color: transparent; background: var(--mesh); color: #fff; box-shadow: 0 4px 14px rgba(88,68,210,.25); }',
                      '.category-tab.active { border-color: transparent; background: var(--mesh); color: #090a0f; font-weight: 750; box-shadow: 0 4px 14px rgba(212,255,50,.25); }')

    # 7. Status indicators with glowing dots
    old_status = '''.status,.model-chip { display:inline-flex; width:max-content; padding:6px 9px; border-radius:999px; background:#eef0f5; color:#62697d; font:700 .6rem var(--font); }
.status.good { background:#e3f5ed; color:var(--success); }
.status.warn { background:#fff1dc; color:var(--warning); }
.status.bad { background:#fff0f2; color:var(--danger); }'''

    new_status = '''.status,.model-chip { display:inline-flex; align-items:center; gap:6px; width:max-content; padding:4px 10px; border-radius:999px; background:var(--surface-soft); color:var(--muted); font:700 .65rem var(--font-mono); border:1px solid var(--line); }
.status::before { content:""; display:inline-block; width:6px; height:6px; border-radius:50%; }
.status.good { background:rgba(212,255,50,0.12); color:#d4ff32; border-color:rgba(212,255,50,0.3); }
.status.good::before { background:#d4ff32; box-shadow:0 0 8px #d4ff32; }
.status.warn { background:rgba(250,204,21,0.12); color:#facc15; border-color:rgba(250,204,21,0.3); }
.status.warn::before { background:#facc15; box-shadow:0 0 8px #facc15; }
.status.bad { background:rgba(244,63,94,0.12); color:#f43f5e; border-color:rgba(244,63,94,0.3); }
.status.bad::before { background:#f43f5e; box-shadow:0 0 8px #f43f5e; }'''

    css = css.replace(old_status, new_status)

    # 8. Admin KPI Metrics & Sparklines
    css = css.replace('.metric:nth-child(3n+1) { background:linear-gradient(135deg,#f0f3ff,#f3efff); }',
                      '.metric:nth-child(3n+1) { background:var(--surface); }')
    css = css.replace('.metric:nth-child(3n+2) { background:linear-gradient(135deg,#edf5ff,#f4f2ff); }',
                      '.metric:nth-child(3n+2) { background:var(--surface); }')
    css = css.replace('.metric span { display:block; color:#747b90; font-size:.58rem; font-weight:700; letter-spacing:.07em; text-transform:uppercase; }',
                      '.metric span { display:block; color:var(--muted); font-size:.65rem; font-weight:700; letter-spacing:.08em; text-transform:uppercase; }')
    css = css.replace('.metric strong { display:block; margin-top:13px; font-size:2rem; letter-spacing:-.04em; }',
                      '.metric strong { display:block; margin-top:10px; font-size:2.2rem; font-family:var(--font-mono); font-weight:800; color:#fff; letter-spacing:-.02em; }')
    css = css.replace('.metric > small { display:block; margin-top:7px; color:var(--muted); font-size:.58rem; line-height:1.4; }',
                      '.metric > small { display:block; margin-top:6px; color:var(--muted); font-size:.68rem; line-height:1.45; }')

    css = css.replace('.metric-detail-button b { display:grid; place-items:center; width:24px; height:24px; border-radius:50%; background:#e8e6ff; transition:.2s; }',
                      '.metric-detail-button b { display:grid; place-items:center; width:24px; height:24px; border-radius:50%; background:var(--surface-soft); border:1px solid var(--line); color:var(--primary); transition:.2s; }')
    css = css.replace('.metric-detail-button:hover b { transform:translate(2px,-2px); background:var(--mesh); color:#fff; }',
                      '.metric-detail-button:hover b { transform:translate(2px,-2px); background:var(--primary); color:#090a0f; }')

    # 9. Tables
    css = css.replace('.table-wrap th { background:#f1f3f8; color:#687085; font-size:.56rem; font-weight:750; letter-spacing:.07em; text-transform:uppercase; }',
                      '.table-wrap th { background:#0d0f16; color:var(--muted); font-size:.68rem; font-weight:750; letter-spacing:.08em; text-transform:uppercase; border-bottom:1px solid var(--line); }')
    css = css.replace('.table-wrap td { padding:13px; border-bottom:1px solid var(--line); text-align:left; vertical-align:top; }',
                      '.table-wrap td { padding:13px; border-bottom:1px solid var(--line); text-align:left; vertical-align:middle; color:var(--text); }')
    css = css.replace('.table-wrap code { color:#555db5; font:650 .65rem monospace; }',
                      '.table-wrap code { color:var(--primary); font:650 .75rem var(--font-mono); }')

    # 10. Dialogs
    css = css.replace('.kpi-dialog::backdrop { background:rgba(18,20,46,.66); backdrop-filter:blur(6px); }',
                      '.kpi-dialog::backdrop { background:rgba(4,5,8,.85); backdrop-filter:blur(10px); }')
    css = css.replace('.kpi-dialog-shell { position:relative; max-height:92vh; overflow:auto; border:1px solid rgba(255,255,255,.8); border-radius:24px; background:linear-gradient(150deg,#fff 0%,#f8f7ff 62%,#edf2ff 100%); }',
                      '.kpi-dialog-shell { position:relative; max-height:92vh; overflow:auto; border:1px solid var(--line); border-radius:24px; background:var(--surface); box-shadow:0 25px 60px rgba(0,0,0,0.85); }')
    css = css.replace('.kpi-dialog-header { display:flex; justify-content:space-between; gap:30px; padding:31px 34px 27px; background:linear-gradient(125deg,#1b1d43 0%,#30276c 56%,#7046c7 100%); color:#fff; }',
                      '.kpi-dialog-header { display:flex; justify-content:space-between; gap:30px; padding:31px 34px 27px; background:var(--surface-soft); border-bottom:1px solid var(--line); color:#fff; }')
    css = css.replace('.kpi-dialog-controls-top { justify-content:flex-start; align-items:end; flex-flow:row wrap; gap:16px; margin-top:0; padding:14px 34px; border-top:0; border-bottom:1px solid #ddddec; background:rgba(245,245,252,.75); }',
                      '.kpi-dialog-controls-top { justify-content:flex-start; align-items:end; flex-flow:row wrap; gap:16px; margin-top:0; padding:14px 34px; border-top:0; border-bottom:1px solid var(--line); background:var(--surface-soft); }')
    css = css.replace('.kpi-dialog-footer { display:flex; justify-content:space-between; gap:20px; padding:15px 34px; border-top:1px solid #dfe0ec; background:rgba(255,255,255,.68); color:#6b7286; }',
                      '.kpi-dialog-footer { display:flex; justify-content:space-between; gap:20px; padding:15px 34px; border-top:1px solid var(--line); background:var(--surface-soft); color:var(--muted); }')

    # 11. Cart, Profile, Settings
    css = css.replace('.cart-summary { position:sticky; top:100px; padding:24px; border-radius:17px; background:linear-gradient(145deg,#262758,#6846c4); color:#fff; box-shadow:var(--shadow); }',
                      '.cart-summary { position:sticky; top:100px; padding:24px; border-radius:17px; background:var(--surface); border:1px solid var(--line); color:#fff; box-shadow:var(--shadow); }')
    css = css.replace('.cart-summary > strong { display:block; margin:8px 0 15px; font-size:3rem; }',
                      '.cart-summary > strong { display:block; margin:8px 0 15px; font-size:3rem; font-family:var(--font-mono); color:var(--primary); }')
    css = css.replace('.cart-item-actions > strong { font-size:1.25rem; }',
                      '.cart-item-actions > strong { font-size:1.35rem; font-family:var(--font-mono); font-weight:800; color:var(--primary); }')

    css = css.replace('.profile-summary-card { position:sticky; top:96px; padding:30px; border:1px solid #dadcef; border-radius:22px; background:linear-gradient(155deg,#f4f2ff,#fff 70%); box-shadow:var(--shadow); }',
                      '.profile-summary-card { position:sticky; top:96px; padding:30px; border:1px solid var(--line); border-radius:22px; background:var(--surface); box-shadow:var(--shadow); }')
    css = css.replace('.profile-avatar-large { display:grid; place-items:center; width:72px; height:72px; margin:25px 0 20px; border-radius:22px; background:var(--mesh); color:#fff; font-size:1.9rem; font-weight:800; box-shadow:0 14px 30px rgba(88,68,210,.25); }',
                      '.profile-avatar-large { display:grid; place-items:center; width:72px; height:72px; margin:25px 0 20px; border-radius:22px; background:var(--mesh); color:#090a0f; font-family:var(--font-mono); font-size:1.9rem; font-weight:800; box-shadow:0 8px 25px rgba(212,255,50,.25); }')

    css = css.replace('.price-card > strong { display:block; margin-top:6px; font-size:2.9rem; letter-spacing:-.04em; }',
                      '.price-card > strong { display:block; margin-top:6px; font-size:2.9rem; font-family:var(--font-mono); font-weight:800; color:var(--primary); letter-spacing:-.04em; }')

    # 12. General replaces for remaining light borders and backgrounds
    css = css.replace('background: #fff;', 'background: var(--surface);')
    css = css.replace('background:#fff;', 'background:var(--surface);')
    css = css.replace('background: #f8f9fc;', 'background: var(--surface-soft);')
    css = css.replace('background:#f8f9fc;', 'background:var(--surface-soft);')
    css = css.replace('background: #f0f2f8;', 'background: var(--surface-soft);')
    css = css.replace('background:#f0f2f8;', 'background:var(--surface-soft);')
    css = css.replace('background: #fbfcfe;', 'background: #090b10;')
    css = css.replace('background:#fbfcfe;', 'background:#090b10;')
    css = css.replace('background: #effaf5;', 'background: rgba(212,255,50,0.12);')
    css = css.replace('background:#effaf5;', 'background:rgba(212,255,50,0.12);')
    css = css.replace('background: #fff2f4;', 'background: rgba(244,63,94,0.12);')
    css = css.replace('background:#fff2f4;', 'background:rgba(244,63,94,0.12);')
    css = css.replace('background: #fff0f2;', 'background: rgba(244,63,94,0.12);')
    css = css.replace('background:#fff0f2;', 'background:rgba(244,63,94,0.12);')

    css = css.replace('border: 1px solid #d7dbe6;', 'border: 1px solid var(--line);')
    css = css.replace('border: 1px solid #e1e5ee;', 'border: 1px solid var(--line);')
    css = css.replace('border: 1px solid #dadcef;', 'border: 1px solid var(--line);')
    css = css.replace('border: 1px solid #d9dced;', 'border: 1px solid var(--line);')
    css = css.replace('border: 1px solid #d9dcf1;', 'border: 1px solid var(--line);')
    css = css.replace('border: 1px solid #dddaf5;', 'border: 1px solid var(--line);')
    css = css.replace('border: 1px solid #d5d9e4;', 'border: 1px solid var(--line);')
    css = css.replace('border: 1px solid #e0e2ed;', 'border: 1px solid var(--line);')
    css = css.replace('border:1px solid #d9dced;', 'border:1px solid var(--line);')
    css = css.replace('border:1px solid #dadcef;', 'border:1px solid var(--line);')
    css = css.replace('border:1px solid #d9dcf1;', 'border:1px solid var(--line);')
    css = css.replace('border:1px solid #e0e2ed;', 'border:1px solid var(--line);')
    css = css.replace('border:1px solid #d5d9e4;', 'border:1px solid var(--line);')

    # Append Sparkline background curves to overview-metrics and observability-metrics
    sparklines = '''
/* High-Tech Glowing Sparklines (Taras Migulko Dashboard Style) */
.overview-metrics .metric:nth-child(1)::after,
.observability-metrics .metric:nth-child(1)::after,
.observability-metrics .metric:nth-child(2)::after {
  content: "";
  position: absolute;
  right: 1.25rem;
  top: 1.8rem;
  width: 80px;
  height: 32px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 40'%3E%3Cpath d='M0 35 Q 25 30 40 15 T 70 20 T 100 5' fill='none' stroke='%23d4ff32' stroke-width='2.5' stroke-linecap='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-size: contain;
  opacity: 0.85;
}
.overview-metrics .metric:nth-child(2)::after,
.observability-metrics .metric:nth-child(3)::after,
.observability-metrics .metric:nth-child(4)::after {
  content: "";
  position: absolute;
  right: 1.25rem;
  top: 1.8rem;
  width: 80px;
  height: 32px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 40'%3E%3Cpath d='M0 10 Q 20 5 45 25 T 75 15 T 100 32' fill='none' stroke='%23f43f5e' stroke-width='2.5' stroke-linecap='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-size: contain;
  opacity: 0.85;
}
.table-wrap tr:hover td { background: var(--surface-soft); }
'''

    css += sparklines

    with open('app/static/css/app.css', 'w', encoding='utf-8') as f:
        f.write(css)

    print(f'Successfully generated app/static/css/app.css (chars: {len(css)})')

if __name__ == '__main__':
    main()
