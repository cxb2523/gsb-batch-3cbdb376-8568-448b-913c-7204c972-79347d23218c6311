#!/usr/bin/env python3
"""Generate the browser shader from the shared Metal-compatible glass source."""
import re
import sys
from pathlib import Path
root=Path(__file__).resolve().parent.parent
shaders=root/'crates/glass-core/shaders'
written={}
# The lens uses the same texture sampling contract as the solid, with a host-supplied tap.
src = (shaders / 'orb.h').read_text()
start = src.index('struct OrbGlass {')
prepare = re.sub(r'\bfloat([234])\b', r'vec\1', src[:start])
prepare = re.sub(r'\binline\s+', '', prepare)
body = src[src.index('\n', start):src.index('\n};', start)]
body = '\n'.join(line for line in body.splitlines() if 'ORB_BOUND' not in line)
body = re.sub(r'\bfloat([234])\b', r'vec\1', body)
written['www/goo/orb.glsl.js'] = (
    '// Generated from crates/glass-core/shaders/orb.h by scripts/gen-shader.py.\n'
    f'export const PREPARE = `{prepare}`;\n'
    f'export default PREPARE + `{body}\n`;\n'
)

veil = re.sub(r'\bfloat([234])\b', r'vec\1', (shaders / 'veil.h').read_text())
veil = re.sub(r'\binline\s+', '', veil)
written['www/goo/veil.glsl.js'] = (
    '// Generated from crates/glass-core/shaders/veil.h by scripts/gen-shader.py.\n'
    f'export default `{veil}`;\n'
)

for path,text in written.items():
 out=root/path
 if out.exists() and out.read_text()==text: continue
 if '--check' in sys.argv: sys.exit(f'{path} is stale; run python3 scripts/gen-shader.py')
 out.write_text(text)
