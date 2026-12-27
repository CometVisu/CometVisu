/* Tile.js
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
 * Shows a tile
 */
qx.Class.define('cv.ui.structure.tile.widgets.Tile', {
  extend: cv.ui.structure.tile.components.AbstractComponent,
  include: cv.ui.structure.tile.MPopup,

  /*
  ***********************************************
    PROPERTIES
  ***********************************************
  */
  properties: {
    backgroundImage: {
      check: 'String',
      nullable: true,
      apply: '_applyBackgroundImage'
    },

    /**
     * Turn this tile into a popup
     */
    popup: {
      check: 'Boolean',
      init: false,
      apply: '_applyPopup'
    },

    outdated: {
      check: 'Boolean',
      init: false,
      apply: '_applyOutdated'
    },

    outdatedMessage: {
      check: 'String',
      nullable: true,
      apply: '_applyOutdatedMessage'
    }
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    // Longest time in ms until the age of the last update is checked again. The timers of a browser stop while the device
    // sleeps, so it is not enough to wait for the moment when it gets outdated.
    MAX_CHECK_INTERVAL: 60000
  },

  /*
  ***********************************************
    EVENTS
  ***********************************************
  */
  events: {
    fullscreenChanged: 'qx.event.type.Data'
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    _fullScreenMode: null,
    _dateFormat: null,
    _lastUpdate: null,
    _maxAge: null,
    _hideTimer: null,
    __outdatedTimer: null,
    __childPopupClosedHandler: null,
    __hrefClickHandler: null,
    __hideTimerIntervalHandler: null,
    __popupCloseButtonHandler: null,

    _checkEnvironment() {
      super._checkEnvironment();
      const parent = this._element.parentElement;
      let isWidget = parent.localName === 'cv-widget' || !!document.getElementById(parent.localName.substring(3));
      this.setWidget(isWidget);
    },

    _init() {
      super._init();
      this._resumeModalPopup();
      this._dateFormat = new qx.util.format.DateFormat(qx.locale.Date.getDateFormat('medium') + ' ' + qx.locale.Date.getTimeFormat('medium'));
      if (this._lastUpdate instanceof Date) {
        // the timer has been stopped while the element was disconnected
        this.checkOutdated();
      }
      this._element.removeEventListener('click', this._openPopupChildBounded);
      this._initPopupChild();
      if (this._element.hasAttribute('background-image')) {
        this.setBackgroundImage(this._element.getAttribute('background-image'));
      }
      if (this._childPopup) {
        if (!this.__childPopupClosedHandler) {
          this.__childPopupClosedHandler = () => {
            this.resetPopup();
          };
        }
        this._childPopup.removeEventListener('closed', this.__childPopupClosedHandler);
        this._childPopup.addEventListener('closed', this.__childPopupClosedHandler);
      }
      if (this._element.querySelector(':scope > label.title')) {
        this._element.classList.add('has-title');
      }

      if (!this._hideTimer) {
        this._hideTimer = new qx.event.Timer(5000);
        this.__hideTimerIntervalHandler = () => {
          const elem = this._element.querySelector(':scope > .outdated-value');
          if (elem && elem.style.display !== 'none') {
            elem.style.display = 'none';
          }
          this._hideTimer.stop();
        };
        this._hideTimer.addListener('interval', this.__hideTimerIntervalHandler);
      }

      if (this._element.hasAttribute('href')) {
        if (!this.__hrefClickHandler) {
          this.__hrefClickHandler = ev => {
          window.open(this._element.getAttribute('href'), this._element.getAttribute('target') ?? '_blank');
          ev.stopPropagation();
          };
        }
        this._element.removeEventListener('click', this.__hrefClickHandler);
        this._element.addEventListener('click', this.__hrefClickHandler);
      }
    },

    _disconnected() {
      this._suspendModalPopup();
      this._element.removeEventListener('click', this._openPopupChildBounded);
      this._element.removeEventListener('click', this.__hrefClickHandler);
      if (this._childPopup && this.__childPopupClosedHandler) {
        this._childPopup.removeEventListener('closed', this.__childPopupClosedHandler);
      }
      if (this._hideTimer) {
        this._hideTimer.stop();
      }
      if (this._autoCloseTimer) {
        this._autoCloseTimer.stop();
      }
      this.__stopOutdatedTimer();
      if (this.__popupCloseButtonHandler && this._headerFooterParent) {
        const closeButton = this._headerFooterParent.querySelector(':scope > button.close');
        if (closeButton) {
          closeButton.removeEventListener('click', this.__popupCloseButtonHandler);
        }
      }
      super._disconnected();
    },

    _applyBackgroundImage(value) {
      if (value) {
        this._element.style.backgroundImage = `url(${value})`;
        let overlay = this._element.querySelector(':scope > div.overlay');
        if (!overlay) {
          overlay = document.createElement('div');
          overlay.classList.add('overlay');
          this._element.insertBefore(overlay, this._element.firstChild);
        }
        this._element.classList.add('has-bg-image');
      } else {
        this._element.style.backgroundImage = '';
        this._element.classList.remove('has-bg-image');
      }
    },

    _applyOutdated(value) {
      let elem = this._element.querySelector(':scope > .outdated');
      if (value) {
        this._element.classList.add('outdated');
        if (!elem) {
          elem = document.createElement('div');
          elem.classList.add('outdated');
          elem.textContent = '!';
          this._element.insertBefore(elem, this._element.firstElementChild);
          // capture all clicks by stealing the initial event
          elem.addEventListener('pointerdown', ev => {
            ev.stopImmediatePropagation();
          });
          elem.addEventListener('click', ev => {
            // show last updated value for 5 seconds
            let valueElem = this._element.querySelector(':scope > .outdated-value');
            if (!valueElem) {
              valueElem = document.createElement('div');
              valueElem.classList.add('outdated-value');
              valueElem.textContent = this.getOutdatedMessage();
              this._element.appendChild(valueElem);
              this._element.insertBefore(valueElem, elem.nextElementSibling);
              // capture all clicks by stealing the initial event
              valueElem.addEventListener('pointerdown', ev => {
                ev.stopImmediatePropagation();
                valueElem.style.display = 'none';
              });
            } else {
              valueElem.style.display = 'block';
            }
            this._hideTimer.start();
          });
        }
        elem.style.display = 'block';
      } else {
        this._element.classList.remove('outdated');
        if (elem) {
          elem.style.display = 'none';
        }
      }
    },

    _applyOutdatedMessage(value) {
      this._element.setAttribute('title', value);
      let valueElem = this._element.querySelector(':scope > .outdated-value');
      if (valueElem) {
        valueElem.textContent = value;
      }
    },

    checkOutdated() {
      this.__stopOutdatedTimer();
      if (this._lastUpdate instanceof Date) {
        if (isNaN(this._lastUpdate.getTime())) {
          this.setOutdated(true);
          this.setOutdatedMessage(qx.locale.Manager.tr('Last update: unknown'));
        } else {
          const age = Math.floor((Date.now() - this._lastUpdate.getTime()) / 1000);
          this.setOutdated(age > this._maxAge);
          this.setOutdatedMessage(qx.locale.Manager.tr('Last update: %1', this._dateFormat.format(this._lastUpdate)));
          this.__scheduleOutdatedCheck();
        }
      } else if (this._lastUpdate === '-') {
        this.setOutdated(true);
        this.setOutdatedMessage(qx.locale.Manager.tr('Last update: unknown'));
      } else {
        this.error('last-update value must be a Date object, but is of type:', typeof this._lastUpdate, this._lastUpdate);
        this.resetOutdatedMessage();
      }
    },

    // there is no other update when e.g. a sensor has failed
    __scheduleOutdatedCheck() {
      if (this.isOutdated() || !isFinite(this._maxAge)) {
        return;
      }
      // the age is counted in full seconds
      const remaining = this._lastUpdate.getTime() + (this._maxAge + 1) * 1000 - Date.now();
      this.__outdatedTimer = setTimeout(
        () => this.checkOutdated(),
        Math.min(remaining, cv.ui.structure.tile.widgets.Tile.MAX_CHECK_INTERVAL)
      );
    },

    __stopOutdatedTimer() {
      clearTimeout(this.__outdatedTimer);
      this.__outdatedTimer = null;
    },

    open() {
      if (this._childPopup) {
        this._openPopupChild();
      } else if (this._headerFooterParent) {
        const target = this._headerFooterParent;
        let closeButton = target.querySelector(':scope > button.close');
        if (!closeButton) {
          closeButton = document.createElement('button');
          closeButton.classList.add('close');
          const icon = document.createElement('i');
          icon.classList.add('ri-close-line');
          closeButton.appendChild(icon);
          target.appendChild(closeButton);
        }
        if (!this.__popupCloseButtonHandler) {
          this.__popupCloseButtonHandler = () => this.setPopup(false);
        }
        closeButton.removeEventListener('click', this.__popupCloseButtonHandler);
        closeButton.addEventListener('click', this.__popupCloseButtonHandler);
        closeButton.style.display = 'block';
        target.classList.add('popup');
        if (this._fullScreenMode) {
          target.classList.add('fullscreen');
          this.fireDataEvent('fullscreenChanged', true);
        }
        this.registerModalPopup();
      }
    },

    close(keepState) {
      if (!keepState) {
        this.setPopup(false);
      }
      if (this._childPopup) {
        this._closePopupChild();
      } else if (this._headerFooterParent) {
        this._headerFooterParent.classList.remove('popup');
        if (this._fullScreenMode) {
          this._headerFooterParent.classList.remove('fullscreen');
          this.fireDataEvent('fullscreenChanged', false);
        }
        let closeButton = this._headerFooterParent.querySelector(':scope > button.close');
        if (closeButton) {
          closeButton.style.display = 'none';
        }
        this.unregisterModalPopup();
      }
      if (this._autoCloseTimer) {
        this._autoCloseTimer.stop();
      }
      this.fireEvent('closed');
    },

    _applyPopup(value) {
      if (value) {
        this.open();
      } else {
        this.close(true);
      }
    },

    /**
     * Handles the incoming data from the backend for this widget
     *
     * @param ev {CustomEvent} stateUpdate event fired from a cv-address component
     */
    onStateUpdate(ev) {
      if (!super.onStateUpdate(ev)) {
        switch (ev.detail.target) {
          case 'background-image':
            this.setBackgroundImage(ev.detail.state);
            break;

          case 'popup':
          case 'fullscreen-popup':
            this._fullScreenMode = ev.detail.target === 'fullscreen-popup';
            if (ev.detail.addressValue) {
              // only open when the sent value equals the fixed value
              // noinspection EqualityComparisonWithCoercionJS
              if (ev.detail.addressValue == ev.detail.state) {
                this.setPopup(true);
                // this is not closing by address, so we set a close timeout to 3 minutes
                if (!this._autoCloseTimer) {
                  this._autoCloseTimer = new qx.event.Timer(180 * 1000);
                  this._autoCloseTimer.addListener('interval', this.close, this);
                }
                this._autoCloseTimer.restart();
              }
            } else {
              // open / close depending on value
              // noinspection EqualityComparisonWithCoercionJS
              this.setPopup(ev.detail.state == 1);
            }
            break;

          case 'last-update':
            this._maxAge = ev.detail.targetConfig && ev.detail.targetConfig.length > 0 ? parseInt(ev.detail.targetConfig.shift()) : Number.POSITIVE_INFINITY;
            this._lastUpdate = ev.detail.state;
            this.checkOutdated();
            break;

          default:
            this.debug('unhandled address target', ev.detail.target);
        }
      }
    },

    /*
    ***********************************************
      DESTRUCTOR
    ***********************************************
    */
    destruct() {
      this._disposeObjects('_autoCloseTimer', '_dateFormat', '_hideTimer');
    }
  },

  defer(QxClass) {
    customElements.define(
      cv.ui.structure.tile.Controller.PREFIX + 'tile',
      class extends QxConnector {
        constructor() {
          super(QxClass);
        }
      }
    );
  }
});
