/* Popup.js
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
 * Creates a popup that contains arbitrary content and can be opened as an overlay over the current UI.
 *
 * @author Tobias Bräutigam
 * @since 2022
 */
qx.Class.define('cv.ui.structure.tile.widgets.Popup', {
  extend: cv.ui.structure.tile.components.AbstractComponent,
  include: cv.ui.structure.tile.MPopup,

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    openedPopups: []
  },

  /*
   ******************************************************
   MEMBERS
   ******************************************************
   */
  members: {
    _closeButton: null,
    __closeButtonClickHandler: null,
    __closeEventHandler: null,
    __portalParent: null,
    __portalPlaceholder: null,
    __portalNextSibling: null,

    __setHeaderPopupOpenState(isOpen) {
      const clippingParent = this._element.closest('[hide-on-scroll="true"]');
      if (clippingParent) {
        clippingParent.classList.toggle('popup-open', isOpen);
      }
    },

    __shouldPortalToBody() {
      return this._element.getAttribute('modal') === 'true';
    },

    __portalToBody() {
      if (!this.__shouldPortalToBody() || this.__portalPlaceholder || this._element.parentElement === document.body) {
        return;
      }

      this.__portalParent = this._element.parentElement;
      this.__portalNextSibling = this._element.nextSibling;
      this.__portalPlaceholder = document.createComment('cv-popup-placeholder');
      this.__portalParent.insertBefore(this.__portalPlaceholder, this._element);
      this.__move(() => document.body.appendChild(this._element));
    },

    /**
     * Moves the popup inside the document. The popup and its content stay connected, without that every
     * element in it would be initialized again (additional event listeners, re-sent states etc.).
     * @param callback {Function} does the DOM operation
     */
    __move(callback) {
      const QxConnector = window.QxConnector;
      const wasMoving = QxConnector.moving;
      QxConnector.moving = this._element.isConnected;
      try {
        callback();
      } finally {
        QxConnector.moving = wasMoving;
      }
    },

    __restoreFromBody() {
      if (!this.__portalPlaceholder || !this.__portalParent) {
        return;
      }

      if (this.__portalPlaceholder.parentNode === this.__portalParent) {
        const restore = () => this.__portalParent.insertBefore(this._element, this.__portalPlaceholder);
        if (this.__portalParent.isConnected) {
          this.__move(restore);
        } else {
          restore();
        }
        this.__portalPlaceholder.remove();
      }

      this.__portalPlaceholder = null;
      this.__portalParent = null;
      this.__portalNextSibling = null;
    },

    _init() {
      super._init();
      this._resumeModalPopup();
      const popup = this._element;
      const closeable = !popup.hasAttribute('closeable') || popup.getAttribute('closeable') === 'true';
      if (closeable) {
        this._closeButton = popup.querySelector(':scope > button.close');
        if (!this._closeButton) {
          this._closeButton = document.createElement('button');
          this._closeButton.classList.add('close');
          const icon = document.createElement('i');
          icon.classList.add('ri-close-line');
          this._closeButton.appendChild(icon);
          popup.insertBefore(this._closeButton, popup.firstChild);
        }
        if (!this.__closeButtonClickHandler) {
          this.__closeButtonClickHandler = ev => {
            ev.stopPropagation();
            this.close();
          };
        }
        this._closeButton.removeEventListener('click', this.__closeButtonClickHandler);
        this._closeButton.addEventListener('click', this.__closeButtonClickHandler);
      }
      if (!this.__closeEventHandler) {
        this.__closeEventHandler = () => {
          this.close();
        };
      }
      popup.removeEventListener('close', this.__closeEventHandler);
      popup.addEventListener('close', this.__closeEventHandler);
      if (popup.hasAttribute('title')) {
        let header = popup.querySelector(':scope > header');
        if (!header) {
          header = document.createElement('header');
          popup.insertBefore(header, popup.firstChild);
        }
        let title = header.querySelector(':scope > h2');
        if (!title) {
          title = document.createElement('h2');
          header.appendChild(title);
        }
        title.textContent = popup.getAttribute('title');
      }
      if (popup.hasAttribute('auto-close-timeout')) {
        const timeoutSeconds = parseInt(popup.getAttribute('auto-close-timeout'));

        if (!isNaN(timeoutSeconds) && !this._autoCloseTimer) {
          this._autoCloseTimer = new qx.event.Timer(timeoutSeconds * 1000);
          this._autoCloseTimer.addListener('interval', () => {
            this._autoCloseTimer.stop();
            this.close();
          });
        } else if (isNaN(timeoutSeconds)) {
          this.error('invalid auto-close-timeout value:', popup.getAttribute('auto-close-timeout'));
        }
      }
    },

    _disconnected() {
      this.__setHeaderPopupOpenState(false);
      if (this._closeButton && this.__closeButtonClickHandler) {
        this._closeButton.removeEventListener('click', this.__closeButtonClickHandler);
      }
      this._element.removeEventListener('close', this.__closeEventHandler);
      this._suspendModalPopup();
      if (this._autoCloseTimer) {
        this._autoCloseTimer.stop();
      }
      super._disconnected();
    },

    open() {
      const popup = this._element;
      if (!popup.hasAttribute('open')) {
        this.__portalToBody();
        popup.setAttribute('open', '');
        if (!this.__portalPlaceholder) {
          this.__setHeaderPopupOpenState(true);
        }
        if (popup.hasAttribute('modal') && popup.getAttribute('modal') === 'true') {
          this.registerModalPopup();
        }
        if (this._autoCloseTimer) {
          this._autoCloseTimer.start();
        }
      }
    },

    close() {
      const popup = this._element;
      if (popup) {
        popup.removeAttribute('open');
        this.__setHeaderPopupOpenState(false);
        if (popup.hasAttribute('modal') && popup.getAttribute('modal') === 'true') {
          this.unregisterModalPopup();
        }
        if (this._autoCloseTimer) {
          this._autoCloseTimer.stop();
        }
        this.__restoreFromBody();
        popup.dispatchEvent(new CustomEvent('closed'));
      }
    },

    /**
     * Handles the incoming data from the backend for this widget.
     * The popup handles the special address-targets:
     *  - open: opens the popup when the address value is 'true' or 1 => no auto closing
     *  - close: closes the popup when the address value is 'false' or 0 => no auto opening
     *  - open-close: the upper both combined => popup visibility fully dependent on the address value, auto-opening + auto-closing
     *
     * @param ev {CustomEvent} stateUpdate event fired from an cv-address component
     */
    onStateUpdate(ev) {
      if (!super.onStateUpdate(ev)) {
        switch (ev.detail.target) {
          case 'open':
            if (ev.detail.addressValue) {
              // only open when the sent value equals the fixed value
              // noinspection EqualityComparisonWithCoercionJS
              if (ev.detail.addressValue == ev.detail.state) {
                this.open();
              }
            } else if (ev.detail.state) {
              this.open();
            }
            break;

          case 'open-close':
            if (ev.detail.state) {
              this.open();
            } else {
              this.close();
            }
            break;

          case 'close':
            if (!ev.detail.state) {
              this.close();
            }
            break;

          default:
            this.debug('unhandled address target', ev.detail.target);
            break;
        }
      }
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this._disposeObjects('_autoCloseTimer');
    if (this._closeButton) {
      this._closeButton.remove();
      this._closeButton = null;
    }
  },

  defer(QxClass) {
    customElements.define(
      cv.ui.structure.tile.Controller.PREFIX + 'popup',
      class extends QxConnector {
        constructor() {
          super(QxClass);
        }
      }
    );
  }
});
