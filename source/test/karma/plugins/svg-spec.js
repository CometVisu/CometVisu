/* svg-spec.js
 *
 * copyright (c) 2010-2027, Christian Mayer and the CometVisu contributors.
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
 * Unit tests for the svg plugin
 */
describe('testing the svg plugin', function () {
  beforeAll(done => {
    cv.TemplateEngine.getInstance().loadParts(['plugin-svg']).then(done, done.fail);
  });

  beforeEach(function () {
    // do not fetch the rollo.svg asset in these unit tests
    spyOn(qx.io.request.Xhr.prototype, 'send');
  });

  it('defers the first value until the svg asset has loaded', function () {
    const widget = this.createTestElement('svg', {}, '', '12/7/60', { transform: 'DPT:5.001', mode: 'read' });
    const raw = cv.Transform.encodeBusAndRaw({ transform: 'DPT:5.001' }, 80).raw;

    // the actor has no lines yet; this must not throw
    expect(() => widget._update('12/7/60', raw)).not.toThrow();
  });

  it('applies the value to the loaded svg lines', function () {
    const widget = this.createTestElement('svg', {}, '', '12/7/60', { transform: 'DPT:5.001', mode: 'read' });
    const actor = widget.getActor();
    actor.innerHTML = Array.from(
      { length: 20 },
      (_, i) => `<line id="line${i + 1}" y1="9" y2="9"></line>`
    ).join('');
    const raw = cv.Transform.encodeBusAndRaw({ transform: 'DPT:5.001' }, 80).raw;

    widget._update('12/7/60', raw);

    expect(parseFloat(actor.querySelector('#line1').getAttribute('y1'))).toBeGreaterThan(9);
    expect(parseFloat(actor.querySelector('#line8').getAttribute('y1'))).toBe(9);
  });
});
