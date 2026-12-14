import sys, os
sys.path.insert(0, os.path.abspath('packages/mcp_system'))
import tools.browser as b

b._ensure_browser()
b._page.goto('https://www.theguardian.com/europe', timeout=30000)

import time
time.sleep(5)

script = """
(startId) => {
    let idCounter = startId;
    const elementsMap = {};
    const interactables = document.querySelectorAll('button, input');
    interactables.forEach(el => {
        const rect = el.getBoundingClientRect();
        if(rect.width > 0 && rect.height > 0) {
            const tag = el.tagName.toLowerCase();
            const text = (el.innerText || el.value || '').trim().substring(0, 50);
            elementsMap[idCounter] = '[' + idCounter + '] <' + tag + '>' + text + '</' + tag + '>';
            el.setAttribute('data-aura-id', idCounter);
            idCounter++;
        }
    });
    return { map: elementsMap, nextId: idCounter };
}
"""
id_counter = 1
elements = {}
for i, frame in enumerate(b._page.frames):
    try:
        res = frame.evaluate(script, id_counter)
        for k, v in res['map'].items():
            elements[str(k)] = {'label': v, 'frame': i, 'url': frame.url}
        id_counter = res['nextId']
    except Exception as e:
        print(f'Frame {i} eval error: {e}')

iframe_elements = {k: v for k, v in elements.items() if v['frame'] > 0}
print('Iframe elements found:', len(iframe_elements))
if iframe_elements:
    for k, v in list(iframe_elements.items())[:5]:
        print(k, v)
