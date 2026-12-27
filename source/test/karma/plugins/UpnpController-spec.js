/* UpnpController-spec.js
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
 * 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA
 */

/**
 * Unit tests for the UPnP controller plugin
 */
describe('testing the upnpcontroller plugin', () => {
  beforeAll(done => {
    cv.util.ScriptLoader.getInstance().setAllQueued(false);
    qx.io.PartLoader.require(
      ['plugin-upnpcontroller'],
      () => {
        cv.util.ScriptLoader.getInstance().addListenerOnce('finished', () => done());
        qx.event.Timer.once(
          () => {
            cv.util.ScriptLoader.getInstance().setAllQueued(true);
            cv.TemplateEngine.getInstance().setPartsLoaded(true);
          },
          this,
          10
        );
      },
      this
    );
  });

  let requests;
  let widget;

  beforeEach(() => {
    requests = [];
    spyOn(qx.io.request, 'Xhr').and.callFake(function (url) {
      const request = {
        type: /([a-z]+)\.php$/.exec(url)[1],
        set: options => (request.data = options.requestData),
        addListener: (type, callback, context) =>
          (request.answer = response => callback.call(context, { getTarget: () => ({ getResponse: () => response }) })),
        send: () => requests.push(request)
      };
      return request;
    });
    widget = null;
  });

  afterEach(() => widget && widget.dispose());

  const STATUS = {
    volume: 20,
    muteState: 0,
    transportState: 'Play',
    title: 'Song',
    artist: 'Band',
    album: 'Best of',
    reltimeResponse: '0:01:00',
    durationResponse: '0:04:00'
  };
  const create = test => {
    widget = test.createTestElement('upnpcontroller', { player_ip_addr: '192.168.0.1', player_port: '1400', debug: 'true' });
    spyOn(widget, 'debug');
    test.initWidget(widget);
    // only the last one
    requests.splice(0, requests.length - 1);
  };
  const find = name => document.querySelector(`#${widget.upnpcontroller_uid}_${name}`);
  const getValue = name => find(name).querySelector('.value').innerText;
  // answer the last command and the status request that follows
  const answer = status => {
    requests[0].answer('');

    expect(requests.map(({ type }) => type)).toEqual([requests[0].type, 'status']);
    requests[1].answer({ ...STATUS, ...status });
  };
  const tap = name => {
    requests.length = 0;
    qx.event.Registration.fireEvent(find(name), 'tap');
    return requests[0];
  };
  const isPressed = name => find(name).classList.contains('switchPressed');

  it('should show the state of the player', function () {
    create(this);

    expect(requests.map(({ type }) => type)).toEqual(['status']);
    expect(requests[0].data).toEqual({ player_ip_addr: '192.168.0.1', port: 1400 });
    requests[0].answer(STATUS);

    expect(['title', 'artist', 'album', 'time', 'volume', 'playButton'].map(getValue)).toEqual([
      'Song',
      'Band',
      'Best of',
      '0:01:00 of 0:04:00',
      '20',
      'Play'
    ]);

    expect(find('progress').getAttribute('value')).toBe('25');
    expect([isPressed('muteButton'), isPressed('playButton')]).toEqual([false, false]);
    widget.refreshUpnpcontroller();
    requests[1].answer(JSON.stringify({ ...STATUS, muteState: 1, transportState: 'Pause' }));

    expect([isPressed('muteButton'), isPressed('playButton')]).toEqual([true, true]);
  });

  it('should also work without a song', function () {
    create(this);
    requests[0].answer({ ...STATUS, reltimeResponse: '0:00:00', durationResponse: '0:00:00' });

    expect(find('progress').getAttribute('value')).toBe('0');
    spyOn(widget, 'error');
    requests[0].answer('no json');

    expect(widget.error).toHaveBeenCalledTimes(1);
    expect(widget.calculateSongProcessed()).toBe(0);
  });

  it('should mute the player', function () {
    create(this);
    requests[0].answer(STATUS);
    const mute = tap('muteButton');

    expect(mute.type).toBe('mute');
    expect(mute.data.mute).toBe(1);
    expect(isPressed('muteButton')).toBeTrue();
    answer({ muteState: 1 });

    expect(tap('muteButton').data.mute).toBe(0);
    expect(isPressed('muteButton')).toBeFalse();
  });

  it('should start and pause the player', function () {
    create(this);
    requests[0].answer(STATUS);

    expect(tap('playButton').type).toBe('pause');
    expect(isPressed('playButton')).toBeTrue();
    answer({ transportState: 'Pause' });

    expect(tap('playButton').type).toBe('play');
    expect(isPressed('playButton')).toBeFalse();
    answer({});

    expect(tap('next').type).toBe('next');
    answer({ title: 'Next song' });

    expect(getValue('title')).toBe('Next song');
    expect(tap('prev').type).toBe('prev');
  });

  it('should change the volume', function () {
    create(this);
    requests[0].answer(STATUS);

    expect(tap('volumeup').data.volume).toBe(25);
    answer({ volume: 25 });

    expect(tap('volumedown').data.volume).toBe(20);
    answer({ volume: 2 });

    expect(tap('volumedown').data.volume).toBe(0);
    answer({ volume: 98 });

    expect(tap('volumeup').data.volume).toBe(100);
  });

  it('should show and hide the playlists', function () {
    create(this);
    const lists = { totalMatches: 2, playLists: [{ name: 'A & <b>B</b>', url: 'a' }, { name: 'C', url: 'c' }] };
    tap('getplaylists').answer(lists);

    expect(getValue('playlistsresult').split('\n').filter(line => line)).toEqual(['A & <b>B</b>', 'C']);
    expect(isPressed('getplaylists')).toBeTrue();
    // are hidden without another request
    expect(tap('getplaylists')).toBeUndefined();
    expect(getValue('playlistsresult')).toBe('');
    expect(isPressed('getplaylists')).toBeFalse();
    spyOn(widget, 'error');
    tap('getplaylists').answer('no json');

    expect(widget.error).toHaveBeenCalledTimes(1);
  });

  it('should be refreshed regularly', function () {
    create(this);
    widget.setRefresh(1000);
    widget._setupRefreshAction();
    widget._timer.fireEvent('interval');

    expect(requests.length).toBe(2);
    widget._timer.stop();
  });
});
