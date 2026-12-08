/* design_setup.js
 *
 * copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 */

qx.event.message.Bus.subscribe('setup.dom.finished.before', function () {
  // A multi-trigger is a segmented selector: its "selected" state uses the same
  // state class that the transient button-press animation toggles. Without
  // this the tapped segment would flash as selected before the backend echo
  // arrives. Opt the widget out of the press animation through its public
  // hook; this keeps the tweak entirely inside the design and the structure
  // stays unaware of it.
  cv.ui.structure.pure.MultiTrigger.prototype.isPressAnimationEnabled = function () {
    return false;
  };

  document.body.classList.add('design-alpine');

  const left = document.querySelector('#navbarLeft');
  const main = document.querySelector('#main');
  const right = document.querySelector('#navbarRight');

  if (left) {
    left.dataset.columns = '6';
  }
  if (main) {
    main.dataset.columns = '12';
  }
  if (right) {
    right.dataset.columns = '6';
  }
});
