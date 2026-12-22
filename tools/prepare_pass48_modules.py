from pathlib import Path
import json
ROOT=Path(__file__).resolve().parents[1]
PLAY=ROOT/'src/website/play'
for name in ('audio-provenance','input-customization','save-ownership','retained-content'):
    js_name={
        'audio-provenance':'audio-system.js',
        'input-customization':'input-customization.js',
        'save-ownership':'save-ownership.js',
        'retained-content':'retained-content.js',
    }[name]
    p=PLAY/js_name
    s=p.read_text(encoding='utf-8')
    contract=json.loads((PLAY/'contracts'/f'{name}-contract.json').read_text(encoding='utf-8'))
    literal=json.dumps(contract,ensure_ascii=False,separators=(',',':'))
    anchor='  const BUILD=57;\n'
    if 'const DEFAULT_CONTRACT=' not in s:
        if anchor not in s: raise SystemExit(f'missing anchor {js_name}')
        s=s.replace(anchor,anchor+f'  const DEFAULT_CONTRACT=Object.freeze({literal});\n',1)
    # Add export to final return object.
    marker='return Object.freeze({'
    pos=s.rfind(marker)
    if pos<0: raise SystemExit(f'missing return {js_name}')
    close=s.find('});',pos)
    segment=s[pos:close]
    if 'DEFAULT_CONTRACT' not in segment:
        s=s[:pos]+s[pos:].replace(marker,marker+'DEFAULT_CONTRACT,',1)
    p.write_text(s,encoding='utf-8')
print('prepared pass48 module defaults')
