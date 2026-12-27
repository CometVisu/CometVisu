/* SpeechHandler-spec.js 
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


describe('test the SpeechHandler', function () {
  var handler = null;
  var spiedSay = null;

  beforeEach(function() {
    handler = cv.core.notifications.SpeechHandler.getInstance();
    spyOn(handler, 'say');
  });

  it('should handle a message', function() {
    var message = {
      topic: 'cv.test',
      message: 'test message'
    };
    var config = {
      skipInitial: true
    };

    handler.handleMessage(message, config);
    // skip initial message
    expect(handler.say).not.toHaveBeenCalled();

    // second call should work
    handler.handleMessage(message, config);

    expect(handler.say).toHaveBeenCalled();
    handler.say.calls.reset();

    message.message = '';
    // nothing to say
    handler.handleMessage(message, config);

    expect(handler.say).not.toHaveBeenCalled();
    message.message = 'test message';

    // test condition
    message.condition = false;
    handler.handleMessage(message, config);

    expect(handler.say).not.toHaveBeenCalled();
    message.condition = true;
    handler.handleMessage(message, config);

    expect(handler.say).toHaveBeenCalled();
    handler.say.calls.reset();

    // test repeat timeout
    config.repeatTimeout = 0;
    handler.handleMessage(message, config);

    expect(handler.say).not.toHaveBeenCalled();
    // override by text
    message.message = '!'+message.message;
    handler.handleMessage(message, config);

    expect(handler.say).toHaveBeenCalled();
    handler.say.calls.reset();
  });

  describe('speaking', () => {
    let synth;
    let voices;

    beforeEach(() => {
      handler.say.and.callThrough();
      voices = [
        { lang: 'en-US', name: 'English', default: true },
        { lang: 'de-DE', name: 'German' }
      ];
      synth = { getVoices: () => voices, speak: jasmine.createSpy('speak'), onvoiceschanged: null };
      spyOnProperty(window, 'speechSynthesis').and.callFake(() => synth);
      // only accepts real voices
      spyOn(window, 'SpeechSynthesisUtterance').and.callFake(function (text) {
        return { text };
      });
    });

    const getSpoken = () => synth.speak.calls.mostRecent().args[0];

    it('should use a voice of the language', () => {
      const locale = qx.locale.Manager.getInstance();
      spyOn(locale, 'getLocale').and.returnValue('de_DE');
      spyOn(locale, 'getLanguage').and.returnValue('de');
      handler.say('Hallo');

      expect(getSpoken()).toEqual({ text: 'Hallo', voice: voices[1] });
      handler.say('Hello', 'en');

      expect(getSpoken().voice).toBe(voices[0]);
      handler.say('Salut', 'fr');

      expect(getSpoken().voice).toBe(voices[0]);
    });

    it('should also work without a default voice', () => {
      voices.shift();
      handler.say('Hello', 'en');

      expect(getSpoken()).toEqual({ text: 'Hello' });
    });

    it('should wait for the voices', () => {
      const all = voices;
      voices = [];
      handler.say('Hello', 'en');

      expect(synth.speak).not.toHaveBeenCalled();
      voices = all;
      synth.onvoiceschanged();

      expect(getSpoken().text).toBe('Hello');
      expect(synth.onvoiceschanged).toBeNull();
    });

    it('should do nothing without browser support', () => {
      synth = undefined;

      expect(() => handler.say('Hello')).not.toThrow();
    });
  });
});
