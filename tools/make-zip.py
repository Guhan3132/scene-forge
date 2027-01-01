# Builds dist/scene-forge.zip from the skill files, for a GitHub release:
#   python tools/make-zip.py && gh release create v1.0.1 dist/scene-forge.zip
import os, zipfile
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
os.makedirs(os.path.join(R, 'dist'), exist_ok=True)
with zipfile.ZipFile(os.path.join(R, 'dist', 'scene-forge.zip'), 'w', zipfile.ZIP_DEFLATED) as z:
    for top in ['SKILL.md', 'README.md', 'LICENSE', 'engine', 'scripts', 'references', 'examples']:
        p = os.path.join(R, top)
        for d, _, fs in ([(R, 0, [top])] if os.path.isfile(p) else os.walk(p)):
            for f in sorted(fs): z.write(os.path.join(d, f), 'scene-forge/' + os.path.relpath(os.path.join(d, f), R).replace(os.sep, '/'))
