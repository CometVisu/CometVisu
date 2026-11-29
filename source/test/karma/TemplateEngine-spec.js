/* TemplateEngine-spec.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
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
 * Unit tests for the templateengine
 *
 * @author Tobias Bräutigam
 * @since 2016
 */
describe('just checking', function () {
  it('should be a singleton TemplateEngine object', function () {
    var engine1 = cv.TemplateEngine.getInstance();
    var engine2 = cv.TemplateEngine.getInstance();

    expect(engine1.classname).toEqual('cv.TemplateEngine');
    expect(engine1).toEqual(engine2);
  });
});

describe('TemplateEngine.loadParts', function () {
  let originalTimeout;

  beforeEach(function () {
    originalTimeout = cv.Config.timeoutStructureLoad;
  });

  afterEach(function () {
    cv.Config.timeoutStructureLoad = originalTimeout;
  });

  it('does not reject a part load that completes before the safety timeout', async function () {
    const engine = cv.TemplateEngine.getInstance();
    let completePart;
    spyOn(qx.io.PartLoader, 'require').and.callFake(function (parts, callback, context) {
      if (parts.includes('test-slow-part')) {
        completePart = () => callback.call(context, ['complete']);
      }
    });

    const promise = engine.loadParts(['test-slow-part']);
    // The part completes before the configured safety timeout and must not
    // have failed the startup.
    await new Promise(resolve => setTimeout(resolve, 2500));
    expect(completePart).toBeDefined();
    completePart();

    await expectAsync(promise).toBeResolved();
  });

  it('rejects immediately when the part loader reports an error', async function () {
    const engine = cv.TemplateEngine.getInstance();
    spyOn(qx.io.PartLoader, 'require').and.callFake(function () {});

    const promise = engine.loadParts(['structure-pure']);
    qx.io.PartLoader.getInstance().fireDataEvent('partLoadingError', 'structure-pure');

    await expectAsync(promise).toBeRejectedWithError(/Failed to load part "structure-pure"/);
  });

  it('reports which part timed out', async function () {
    const engine = cv.TemplateEngine.getInstance();
    spyOn(qx.io.PartLoader, 'require').and.callFake(function () {});
    cv.Config.timeoutStructureLoad = 50;

    const promise = engine.loadParts(['test-timeout-part']);

    await expectAsync(promise).toBeRejectedWithError(/Timeout while loading part\(s\): test-timeout-part/);
  });
});
