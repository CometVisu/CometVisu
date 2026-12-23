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

describe('testing the XML prettifier', () => {
  const format = text => cv.util.Prettifier.xml(new DOMParser().parseFromString(text, 'text/xml'));

  it('should keep what is around the root element', () => {
    const text = format('<?xml version="1.0"?><!-- license --><?style a="b"?><a><?inner x?><b/></a><!-- end -->');

    expect(text.split('\n').map(line => line.trimEnd())).toEqual([
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!-- license -->',
      '<?style a="b"?>',
      '<a>',
      '  <?inner x?>',
      '  <b />',
      '</a>',
      '<!-- end -->',
      ''
    ]);

    expect(format(text)).toBe(text);
  });

  it('should not add spaces to a text', () => {
    const text = format('<a><p>Text <!--c-->more <![CDATA[x]]>end</p></a>');

    expect(text).toContain('<p>Text <!--c-->more <![CDATA[x]]>end</p>');
    expect(format(text)).toBe(text);
  });
});
