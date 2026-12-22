#!/usr/bin/env python3
"""Refresh exact source receipts and stage the complete static website."""
from pathlib import Path
import argparse,hashlib,json,os,re,shutil,subprocess
from download_full_map import parse_index,verify_files
ROOT=Path(__file__).resolve().parents[1]
SITE=ROOT/'src/website';PLAY=SITE/'play';MAP=PLAY/'assets/worlds/north-berwick/full-map'
STAGE=ROOT/'build/full-site'
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def main():
    global STAGE
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=STAGE)
    args=parser.parse_args()
    STAGE=args.output.resolve()
    if STAGE==ROOT or STAGE in ROOT.parents or STAGE==SITE or STAGE.is_relative_to(SITE):
        raise ValueError('Build output must be a separate generated directory, not the source tree or its parent.')
    receipt_path=STAGE.parent/(STAGE.name+'.build.json')
    if STAGE.exists() and any(STAGE.iterdir()):
        if not receipt_path.is_file() or json.loads(receipt_path.read_text()).get('directory')!=str(STAGE):
            raise ValueError('Refusing to synchronize an unrecognized nonempty output directory. Choose an empty build output.')
    for inventory,directory in [(MAP/'file-index.json',MAP),(ROOT/'baseline/omitted-site-files.json',SITE)]:
        result=verify_files(parse_index(inventory.read_bytes()),directory)
        if not result['complete']:
            raise ValueError(f'Restore static assets before building: {inventory.name}; {len(result["missing"])} missing, {len(result["invalid"])} invalid. See docs/FULL_MAP_SOURCE_AND_DEPLOYMENT.md.')
    for p in PLAY.glob('*.js'):
        subprocess.run(['node','--check',str(p)],check=True,capture_output=True)
    contract_path=PLAY/'contracts/source-boundaries-contract.json';contract=json.loads(contract_path.read_text())
    for row in contract['modules']:
        p=PLAY/row['file'];row.update(currentModuleSha256=digest(p),currentModuleBytes=p.stat().st_size,build68ModuleSha256=digest(p),build68ModuleBytes=p.stat().st_size)
    contract['entry'].update(currentBytes=(PLAY/'index.html').stat().st_size,currentSha256=digest(PLAY/'index.html'))
    contract['extensions']=[{'file':n,'sha256':digest(PLAY/n),'bytes':(PLAY/n).stat().st_size} for n in ['full-map-collision.js','full-map-runtime.js']]
    write(contract_path,contract)
    index=[]
    for p in sorted(MAP.rglob('*')):
        if p.is_file() and p.name!='file-index.json':index.append({'path':p.relative_to(MAP).as_posix(),'bytes':p.stat().st_size,'sha256':digest(p)})
    write(MAP/'file-index.json',{'schema':'north-berwick-runtime-files-v1','version':'R1-runtime-20261222','files':index,'totalBytes':sum(f['bytes'] for f in index)})
    subprocess.run(['python',str(ROOT/'tools/generate_shell_manifest.py')],cwd=ROOT,check=True)
    files=[p for p in SITE.rglob('*') if p.is_file()]
    assert len(files)<20000
    assert all(p.stat().st_size<25*1024*1024 for p in files)
    for p in [PLAY/'index.html',SITE/'index.html',SITE/'full-map/index.html']:
        for ref in re.findall(r'(?:src|href)=["\']([^"\']+)',p.read_text()):
            if ref.startswith(('http:','https:','#','data:','blob:','mailto:')):continue
            clean=ref.split('?',1)[0].split('#',1)[0]
            if not clean:continue
            dest=SITE/clean.lstrip('/') if clean.startswith('/') else p.parent/clean
            if dest.is_dir():dest=dest/'index.html'
            assert dest.is_file(),(p,ref)
    receipt={'schema':'reborn-full-map-source-receipt-v1','runtime':'0.65.0-full-map-p068','baseline':json.loads((ROOT/'baseline/upload-comparison.json').read_text()),'sourceWebsite':'src/website','sourceCode':[{'path':p.relative_to(SITE).as_posix(),'sha256':digest(p),'bytes':p.stat().st_size} for p in files if p.suffix in ['.js','.html','.css'] and '/full-map/' not in p.relative_to(SITE).as_posix()], 'runtimeMap':'play/assets/worlds/north-berwick/full-map/manifest.json','runtimeFileIndex':'play/assets/worlds/north-berwick/full-map/file-index.json','historicalEvidence':'Earlier audit images and archived downloads retain their original release labels.'}
    for p in [SITE/'release-source.json',PLAY/'release-source.json']:write(p,receipt)
    STAGE.mkdir(parents=True,exist_ok=True)
    for p in SITE.rglob('*'):
        if not p.is_file():continue
        out=STAGE/p.relative_to(SITE);out.parent.mkdir(parents=True,exist_ok=True)
        if out.exists():out.unlink()
        try:os.link(p,out)
        except OSError:shutil.copy2(p,out)
    for p in STAGE.rglob('*'):
        if p.is_file() and not (SITE/p.relative_to(STAGE)).is_file():p.unlink()
    files=[p for p in STAGE.rglob('*') if p.is_file()]
    report={'directory':str(STAGE),'files':len(files),'bytes':sum(p.stat().st_size for p in files),'largestFileBytes':max(p.stat().st_size for p in files),'runtime':'0.65.0-full-map-p068','manifestSha256':digest(MAP/'manifest.json'),'fileIndexSha256':digest(MAP/'file-index.json'),'shellSha256':digest(PLAY/'shell-manifest.json')}
    (ROOT/'evidence').mkdir(exist_ok=True)
    write(ROOT/'evidence/staged-release.json',report)
    write(receipt_path,report)
    print(json.dumps(report,indent=2))
if __name__=='__main__':main()
