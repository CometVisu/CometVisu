/*
 * Copyright (c) 2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */


/**
 * Unit tests for the animated pipes in SVG backdrops
 */
describe('testing cv.ui.TrickOMatic', () => {
  let svg;

  const run = content => {
    svg = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${content}</svg>`, 'image/svg+xml');
    // getTotalLength needs a rendered element
    const root = document.importNode(svg.documentElement, true);
    document.body.appendChild(root);
    const doc = {
      querySelectorAll: selector => root.querySelectorAll(selector),
      querySelector: selector => (selector === 'svg' ? root : root.querySelector(selector)),
      createElementNS: (ns, name) => document.createElementNS(ns, name)
    };
    cv.ui.TrickOMatic.run.call({ getSVGDocument: () => doc });
    return root;
  };
  const path = style => `<path d="M0 0L100 0" style="${style}"/>`;

  it('should wait for the document', () => {
    expect(() => cv.ui.TrickOMatic.run.call({ getSVGDocument: () => null })).not.toThrow();
  });

  it('should add highlights to pipes', () => {
    const root = run(`<g class="pipe_group">${path('stroke:#ff0000;stroke-width:10')}</g>`);
    const clones = Array.from(root.querySelectorAll('.pipe-o-matic_clone'));

    // the thinnest one is on top
    expect(clones.map(clone => clone.style.strokeWidth)).toEqual(['2', '4', '6', '8'].reverse().sort());
    expect(clones[0].style.stroke).toBe('rgb(255, 255, 255)');
    expect(root.firstElementChild.textContent).toContain('.flow_active path');
  });

  it('should show the flow depending on the state', () => {
    const model = cv.data.Model.getInstance();
    model.onUpdate('1/1/1', 1);
    const root = run(
      `<g class="show_flow" data-cometvisu-active="1/1/1">${path('stroke:#ff0000')}</g>
       <g class="show_flow">${path('stroke:rgb(0,0,255)')}</g>`
    );
    const [active, plain] = root.querySelectorAll('.show_flow');

    expect(active.querySelectorAll('.flow-o-matic_clone').length).toBe(10);
    // from the color of the pipe to black
    const blues = Array.from(plain.querySelectorAll('.flow-o-matic_clone')).map(clone => clone.style.stroke);

    expect(blues).toContain('rgb(0, 0, 0)');
    expect(blues).toContain('rgb(0, 0, 229)');
    expect(active.classList.contains('flow_active')).toBeTrue();
    expect(plain.classList.contains('flow_active')).toBeFalse();
    model.onUpdate('1/1/1', 0);

    expect(active.classList.contains('flow_active')).toBeFalse();
    model.onUpdate('1/1/1', 'ON');

    expect(active.classList.contains('flow_active')).toBeTrue();
  });
});
