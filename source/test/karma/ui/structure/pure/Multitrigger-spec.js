/* Multitrigger-spec.js 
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
 * Unit tests for multitrigger widget
 *
 */
describe('testing a multitrigger widget', function() {
  it('should test the multitrigger creator', function() {
    const [widget, element] = this.createTestWidgetString('multitrigger', {}, '<label>Test</label>');

    expect(element).toHaveClass('multitrigger');
    expect(element).toHaveLabel('Test');

    expect(widget.getPath()).toBe('id_0');
  });

  it('should test the multitrigger creator with buttons', function() {
    const [widget, element] = this.createTestWidgetString('multitrigger', {
      'showstatus': 'true',
      'mapping': 'test'
    }, '<buttons><button label="B1">1</button><button label="B2">2</button><button label="B3">3</button><button label="B4">4</button></buttons>');

    qx.event.message.Bus.dispatchByName('setup.dom.finished');

    var values = element.querySelectorAll('div.actor > div.value');
    for (var i=0; i<4; i++) {
      expect(values[i].innerText).toBe('B'+(i+1));
    }
  });

  it('should update an multitrigger widget', async function() {
    var creator = this.createTestElement('multitrigger', {
      'showstatus': 'true'
    }, '<buttons><button label="B1">1</button><button label="B2">2</button><button label="B3">3</button><button label="B4">4</button></buttons>', null, {'transform': '4.001'});
    this.initWidget(creator);

    var getActors = function() {
      return this.container.children[0].querySelectorAll('.actor_container .actor');
    }.bind(this);

    var check = function(index) {
      getActors().forEach(function(actor, i) {
        if (index === i) {
          expect(actor).toHaveClass('switchPressed');
          expect(actor).not.toHaveClass('switchUnpressed');
        } else {
          expect(actor).not.toHaveClass('switchPressed');
          expect(actor).toHaveClass('switchUnpressed');
        }
      });
    };

    // The widget applies incoming values in a deferred call, so wait for the
    // expected DOM state instead of relying on a fixed delay. A fixed delay is
    // racy under load (as seen on CI), where the deferred call may not have run
    // yet when the assertion executes.
    var waitForPressed = function(index) {
      return new Promise(function(resolve, reject) {
        var start = Date.now();
        var poll = function() {
          var actor = getActors()[index];
          if (actor && actor.classList.contains('switchPressed')) {
            resolve();
          } else if (Date.now() - start > 2000) {
            reject(new Error('timeout waiting for actor ' + index + ' to be pressed'));
          } else {
            window.setTimeout(poll, 10);
          }
        };
        poll();
      });
    };

    for (var i = 1; i <= 4; i++) {
      creator.update('12/7/37', i.toString());
      await waitForPressed(i - 1);
      check(i - 1);
    }
  });

  it('should trigger the multitrigger action', function() {
    var creator = this.createTestElement('multitrigger', {
      'showstatus': 'true'
    }, '<buttons><button label="B1">1</button><button label="B2">2</button><button label="B3">3</button><button label="B4">4</button></buttons>', '<address transform="DPT:4.001" mode="read">1/0/0</address>', {'transform': '4.001'});
    spyOn(creator, 'sendToBackend');
    var actors = this.container.children[0].querySelectorAll('.actor_container .actor');

    expect(actors.length).not.toBe(0);

    this.initWidget(creator);
    var Reg = qx.event.Registration;

    Reg.fireEvent(actors[0], 'tap', qx.event.type.Event, []);

    expect(creator.sendToBackend).toHaveBeenCalledWith('1');

    Reg.fireEvent(actors[1], 'tap', qx.event.type.Event, []);

    expect(creator.sendToBackend).toHaveBeenCalledWith('2');

    Reg.fireEvent(actors[2], 'tap', qx.event.type.Event, []);

    expect(creator.sendToBackend).toHaveBeenCalledWith('3');

    Reg.fireEvent(actors[3], 'tap', qx.event.type.Event, []);

    expect(creator.sendToBackend).toHaveBeenCalledWith('4');
  });
});
