/* ClientFilter.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General
 * Public License for more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */

/**
 * Client ID whitelist/blacklist matching.
 *
 * This implements the same semantics as the `systemtrigger` widget (PR #1574)
 * so settings (e.g. the screen saver and the burn-in protection) can be
 * restricted to specific clients:
 * - `whitelist`: only matching clients act; when set and the client ID is
 *   unknown (null) the client does not act.
 * - `blacklist`: matching clients never act, regardless of the whitelist.
 *
 * Patterns are comma separated and support `*` (any number of characters) and
 * `?` (a single character), e.g. `visu-*` or `visu-?`.
 */
qx.Class.define('cv.util.ClientFilter', {
  type: 'static',

  statics: {
    /**
     * Split a comma separated pattern list.
     *
     * @param value {String|null} raw pattern list
     * @return {Array<String>} the patterns
     */
    split(value) {
      return value
        ? String(value)
            .split(',')
            .map(item => item.trim())
            .filter(item => item !== '')
        : [];
    },

    /**
     * Convert a simple placeholder pattern into a RegExp.
     *
     * @param pattern {String} pattern with `*` and `?` placeholders
     * @return {RegExp} the compiled expression
     */
    patternToRegExp(pattern) {
      const escaped = String(pattern).replace(/[.+^${}()|[\]\\]/g, '\\$&');
      return new RegExp('^' + escaped.replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
    },

    /**
     * @param clientID {String} the client ID
     * @param patterns {Array<String>} patterns to test
     * @return {Boolean} true when at least one pattern matches
     */
    matchesAny(clientID, patterns) {
      return patterns.some(pattern => cv.util.ClientFilter.patternToRegExp(pattern).test(clientID));
    },

    /**
     * Check whether a client is allowed.
     *
     * @param clientID {String|null} the current client ID
     * @param whitelist {String|null} comma separated whitelist patterns
     * @param blacklist {String|null} comma separated blacklist patterns
     * @return {Boolean} true when the client may act
     */
    isAllowed(clientID, whitelist, blacklist) {
      const blocked = cv.util.ClientFilter.split(blacklist);
      if (
        clientID !== null &&
        clientID !== undefined &&
        blocked.length &&
        cv.util.ClientFilter.matchesAny(clientID, blocked)
      ) {
        return false;
      }
      const allowed = cv.util.ClientFilter.split(whitelist);
      if (allowed.length) {
        return clientID !== null && clientID !== undefined && cv.util.ClientFilter.matchesAny(clientID, allowed);
      }
      return true;
    }
  }
});
