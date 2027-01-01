# Rebuilds docs/scene-forge.zip from the skill files. Run after every change: python docs/make-zip.py
import os, zipfile
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
with zipfile.ZipFile(os.path.join(R, 'docs', 'scene-forge.zip'), 'w', zipfile.ZIP_DEFLATED) as z:
    for top in ['SKILL.md', 'README.md', 'LICENSE', 'engine', 'scripts', 'references', 'examples']:
        p = os.path.join(R, top)
        for d, _, fs in ([(R, 0, [top])] if os.path.isfile(p) else os.walk(p)):
            for f in sorted(fs): z.write(os.path.join(d, f), 'scene-forge/' + os.path.relpath(os.path.join(d, f), R).replace(os.sep, '/'))
