/* LongPolling.js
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
'use strict';

qx.Class.define('cv.io.transport.LongPolling', {
  extend: qx.core.Object,

  /*
  ******************************************************
    CONSTRUCTOR
  ******************************************************
  */
  /**
   *
   * @param client {cv.io.Client}
   */
  construct(client) {
    this.client = client;
    this.watchdog = new cv.io.Watchdog();
    this.watchdog.setClient(client);
  },

  /*
  ******************************************************
    MEMBERS
  ******************************************************
  */
  members: {
    /** @type {cv.io.Watchdog} */
    watchdog: null,
    doRestart: false, // are we currently in a restart, e.g. due to the watchdog?
    xhr: null, // the ongoing AJAX request
    lastIndex: -1, // index returned by the last request
    retryCounter: 0, // count the number of retries (reset with each valid response)
    retryServerErrorCounter: 0, // count the number of successive temporary server errors
    sessionId: null,
    /** @type {cv.io.Client} */
    client: null,
    running: null,
    /** @type {Number} */
    __backendErrorRetryCount: 0,
    /** @type {Function|null} */
    __visibilityHandler: null,

    /** Maximum retry counter value to prevent unbounded growth
     * when the tab is backgrounded for extended periods. */
    MAX_RETRY_COUNTER: 10,

    /** Delay in ms before the next read request is sent while knxd is
     * unavailable. The backend answers immediately in that state, so a
     * long-poll timeout cannot throttle the requests. */
    KNXD_DOWN_RETRY_DELAY: 5000,

    /** timer of the pending read request while knxd is not available */
    __knxdRetryTimer: null,

    /** timer of a planned restart */
    __restartTimer: null,

    /**
     * This function gets called once the communication is established
     * and this.client information is available.
     *
     * @param args {Array} arguments from the XHR response callback
     * @param connect {Boolean} whether to start the connection or not
     */
    handleSession(args, connect) {
      const json = this.client.getResponse(args);
      this.sessionId = json.s;
      if (!Object.prototype.hasOwnProperty.call(json, 'v')) {
        this.error('CometVisu protocol error: missing protocol version');
        this.client.showError(cv.io.Client.ERROR_CODES.PROTOCOL_MISSING_VERSION, json);
      } else {
        this.version = json.v.split('.', 3);

        if (parseInt(this.version[0]) > 0 || parseInt(this.version[1]) > 1) {
          this.error('ERROR CometVisu Client: too new protocol version (' + json.v + ') used!');
        }
        if (connect) {
          this.connect();
        }
      }
    },

    connect() {
      this.running = true;

      // Register a visibility change listener to recover from background tab
      // suspension. Browsers heavily throttle setTimeout/setInterval in
      // background tabs, so the watchdog and retry timers can be delayed
      // by minutes. This handler ensures an immediate restart when the
      // user returns to the tab.
      if (!this.__visibilityHandler && typeof document !== 'undefined' && document.addEventListener) {
        this.__visibilityHandler = this.__onVisibilityChange.bind(this);
        document.addEventListener('visibilitychange', this.__visibilityHandler);
      }

      // send first request

      let data = [];
      let successCallback = null;
      if (this.client.initialAddresses.length) {
        data = this.client.buildRequest(this.client.initialAddresses);
        successCallback = this.handleReadStart;
      } else {
        // old behaviour -> start full query
        data = this.client.buildRequest();
        successCallback = this.handleRead;
      }
      this.__startReading(data, successCallback);
      this.watchdog.start(5);
    },

    /**
     * Handle document visibility changes. When the page becomes visible
     * again after being in a background tab, force a connection restart
     * to recover from any throttled or broken long-polling requests.
     */
    __onVisibilityChange() {
      if (document.visibilityState === 'visible' && this.running) {
        this.info('Page became visible - restarting connection to recover from background tab suspension');
        this.restart();
      }
    },

    __startReading(data, callback) {
      data ??= this.client.buildRequest();
      callback ??= this.handleRead;
      data.t = 0;
      const options = {
        beforeSend: this.beforeSend.bind(this),
        listeners: {
          error: this.handleError
        }
      };

      this.xhr = this.client.doRequest(this.client.getResourcePath('read'), data, callback, this, options);
    },

    /**
     * Handle a response that reports a lost connection of the backend to knxd.
     * The backend itself is reachable, so the connection must stay alive, only
     * the read requests have to be repeated until knxd is back. As there is no
     * long-poll wait while knxd is gone (nothing can arrive), the requests are
     * throttled here.
     *
     * @param response {Object|String} body of the failed response
     */
    __handleKnxdOutage(response) {
      let json = response;
      if (typeof json === 'string') {
        try {
          json = JSON.parse(json);
        } catch (e) {
          json = null;
        }
      }
      const isNewOutage = this.client.reportKnxdStatus(json) === 'outage';
      // the backend is reachable, therefore this is no connection loss
      this.client.setConnected(true);
      this.client.setDataReceived(true);
      if (json && typeof json === 'object') {
        if (typeof json.i === 'number') {
          this.lastIndex = json.i;
        }
        if (isNewOutage && json.d && typeof json.d === 'object') {
          // the backend sends the values it has received last, keep them
          this.client.update(json.d);
        }
      }
      this.retryServerErrorCounter = 0; // this is no server error
      this.doRestart = false;
      if (this.running) {
        this.info(`knxd is not available, retrying in ${this.KNXD_DOWN_RETRY_DELAY} ms`);
        this.watchdog.ping();
        if (!this.watchdog.isActive()) {
          this.watchdog.start(5);
        }
        this.__knxdRetryTimer = qx.event.Timer.once(
          function () {
            this.__knxdRetryTimer = null;
            if (this.running && !this.isDisposed()) {
              // only ask for new values, the backend keeps the last ones anyway
              const data = this.client.buildRequest();
              if (this.lastIndex >= 0) {
                data.i = this.lastIndex;
              }
              this.__startReading(data);
            }
          },
          this,
          this.KNXD_DOWN_RETRY_DELAY
        );
      }
    },

    /**
     * This function gets called once the communication is established
     * and this.client information is available
     */
    handleRead() {
      let json = this.client.getResponse(Array.prototype.slice.call(arguments, 0));

      // The response might still be a raw JSON string if auto-parsing failed
      if (typeof json === 'string') {
        try {
          json = JSON.parse(json);
        } catch (e) {
          // Backend might return single-quoted JSON like {'error':'Foo'},
          // which is not valid per spec. Normalize quotes and retry.
          try {
            json = JSON.parse(json.replace(/'/g, '"'));
          } catch (e2) {
            // not parseable as JSON, leave as-is
          }
        }
      }

      if (this.doRestart || (!json && this.lastIndex === -1)) {
        this.client.setDataReceived(false);
        if (this.running) {
          // cap retryCounter to prevent unbounded growth when the tab
          // stays in background for extended periods (each timeout
          // increments the counter without a successful response to reset it)
          this.retryCounter = Math.min(this.retryCounter, this.MAX_RETRY_COUNTER);
          const delay = 100 * Math.pow(this.retryCounter, 2);
          this.retryCounter = Math.min(this.retryCounter + 1, this.MAX_RETRY_COUNTER);
          if (this.doRestart) {
            // planned restart, only inform user
            this.info(`restarting XHR read requests in ${delay} ms as planned`);
          } else {
            this.info(`restarting XHR read requests in ${delay} ms as forced to`);
          }
          if (!this.watchdog.isActive()) {
            // watchdog has been stopped in the abort function -> restart it
            this.watchdog.start(5);
          }
          this.__planRestart(() => {
            this.__startReading();
            this.watchdog.ping(true);
          }, delay);
        }
        return;
      }

      if (json && Object.prototype.hasOwnProperty.call(json, 'error')) {
        // Backend returned an error response (e.g. {"error":"Read failed"})
        this.error('Backend error: ' + json.error, JSON.stringify(json));

        this.__backendErrorRetryCount++;

        if (this.__backendErrorRetryCount === 1) {
          // First failure: restart silently
          this.restart();
          return;
        }

        const maxRetries = this.client.backend.maxRetries || 3;
        if (this.__backendErrorRetryCount <= maxRetries) {
          // Show self-healing notification (will auto-resolve on successful reconnect)
          this.client.showError(cv.io.Client.ERROR_CODES.BACKEND_ERROR, json);
          // Restart with exponential backoff delay
          const delay = 1000 * Math.pow(2, this.__backendErrorRetryCount - 2);
          this.watchdog.stop();
          this.__planRestart(() => {
            this.restart();
            this.watchdog.start(5);
          }, delay);
          return;
        }

        // Max retries reached: show final error, stop retrying
        this.client.showError(cv.io.Client.ERROR_CODES.BACKEND_ERROR_MAX_RETRIES, json);
        return;
      }

      let data;
      if (json && !this.doRestart) {
        if (!Object.prototype.hasOwnProperty.call(json, 'i')) {
          this.error('CometVisu protocol error: backend responded to a read request without an "i"-parameter');

          this.client.showError(cv.io.Client.ERROR_CODES.PROTOCOL_INVALID_READ_RESPONSE_MISSING_I, json);

          return;
        }
        if (this.client.reportKnxdStatus(json) === 'recovery') {
          // knxd is back, the values might have changed while the backend
          // was not able to reach the bus -> reload all data
          this.restart(true);
          return;
        }
        this.lastIndex = json.i;
        data = json.d;
        this.readResendHeaderValues();
        this.client.update(data);
        if (this.__backendErrorRetryCount > 0) {
          this.client.showError(cv.io.Client.ERROR_CODES.BACKEND_ERROR, null); // clear self-healing notification
        }
        this.__backendErrorRetryCount = 0; // reset on success
        this.retryCounter = 0;
        this.client.setDataReceived(true);
        this.client.setConnected(true);
      }

      this.retryServerErrorCounter = 0; // server has successfully responded
      if (this.running) {
        // keep the requests going
        data = this.client.buildRequest();
        data.i = this.lastIndex;
        const url = this.xhr.getUrl().split('?').shift() + '?' + this.client.getQueryString(data);
        this.xhr.setUrl(url);
        this.xhr.send();
        this.watchdog.ping();
      }
    },

    handleReadStart() {
      const json = this.client.getResponse(Array.prototype.slice.call(arguments, 0));

      if (!json && this.lastIndex === -1) {
        this.client.setDataReceived(false);
        if (this.running) {
          // retry initial request
          this.xhr.send();
          this.watchdog.ping();
        }
        return;
      }
      if (json && !this.doRestart) {
        this.readResendHeaderValues();
        this.client.reportKnxdStatus(json);
        this.client.update(json.d);
        this.client.setDataReceived(true);
        this.client.setConnected(true);
      }
      this.retryServerErrorCounter = 0; // server has successfully responded
      if (this.running) {
        // keep the requests going, but only
        // request
        // addresses-startPageAddresses
        const diffAddresses = [];
        for (let i = 0; i < this.client.addresses.length; i++) {
          if (!this.client.initialAddresses.includes(this.client.addresses[i])) {
            diffAddresses.push(this.client.addresses[i]);
          }
        }
        const data = this.client.buildRequest(diffAddresses.length ? diffAddresses : null);
        if (!diffAddresses.length && typeof json?.i === 'number') {
          // everything has been read already, only new values are needed
          this.lastIndex = json.i;
          data.i = this.lastIndex;
        } else {
          data.t = 0;
        }
        const url = this.xhr.getUrl().split('?').shift() + '?' + this.client.getQueryString(data);
        this.xhr.setUrl(url);
        this.xhr.removeListener('success', this.handleReadStart, this);
        this.xhr.addListener('success', this.handleRead, this);
        this.xhr.send();
        this.watchdog.ping();
      }
    },

    /**
     * Restart the read requests later. There is only one planned restart at a time, two of them would lead to two
     * parallel read requests, that never end.
     * @param callback {Function}
     * @param delay {Number} in ms
     */
    __planRestart(callback, delay) {
      this.__clearTimers();
      this.__restartTimer = qx.event.Timer.once(
        function () {
          this.__restartTimer = null;
          callback();
        },
        this,
        delay
      );
    },

    /**
     * Stop and dispose the timers of a planned restart and of a pending read retry that was scheduled during a knxd
     * outage.
     */
    __clearTimers() {
      if (this.__knxdRetryTimer) {
        this.__knxdRetryTimer.stop();
        this.__knxdRetryTimer.dispose();
        this.__knxdRetryTimer = null;
      }
      if (this.__restartTimer) {
        this.__restartTimer.stop();
        this.__restartTimer.dispose();
        this.__restartTimer = null;
      }
    },

    /**
     * This function gets called on an error
     *
     *
     * @param ev {Event}
     */
    handleError: qx.core.Environment.select('cv.xhr', {
      qx(ev) {
        const req = ev.getTarget();
        const status = req.getStatus();

        // Status 0 indicates an aborted connection (timeout, network error).
        // Treat it like a connection loss: trigger an immediate restart,
        // as waiting for the watchdog adds unnecessary latency and can
        // lead to a zombie state if the watchdog timing is unlucky.
        if (status === 0 && this.running && !this.doRestart) {
          this.info('Connection timeout (status 0) detected - restarting');
          req.serverErrorHandled = true;
          this.restart();
          return;
        }

        // The backend is reachable but has lost the connection to knxd. That
        // is not a problem of the connection to the backend itself, so keep
        // the connection alive and continue reading when knxd is back.
        if (this.running && cv.io.Client.getKnxdStatus(req.getResponse())) {
          req.serverErrorHandled = true;
          this.__handleKnxdOutage(req.getResponse());
          return;
        }

        // check for temporary server errors and retry a few times
        if (
          [408, 444, 499, 502, 503, 504].indexOf(status) >= 0 &&
          this.retryServerErrorCounter < this.client.backend.maxRetries
        ) {
          this.info(`Temporary connection problem (status: ${status}) - retry count: ${this.retryServerErrorCounter}`);

          this.retryServerErrorCounter++;
          req.serverErrorHandled = true;
          this.restart();
          return;
        }
        // ignore error when connection is irrelevant
        if (this.running && req.getReadyState() !== 4 && !this.doRestart && status !== 0) {
          this.error('Error! Type: "' + req.getResponse() + '" readyState: ' + req.getStatusText());
          this.client.setConnected(false);
        }
      },
      jquery(xhr, str, excptObj) {
        // Status 0 indicates an aborted connection (timeout, network error).
        if (xhr.status === 0 && this.running && !this.doRestart) {
          this.info('Connection timeout (status 0) detected - restarting');
          this.restart();
          return;
        }

        // The backend is reachable but has lost the connection to knxd, see
        // the qooxdoo variant above.
        if (this.running && cv.io.Client.getKnxdStatus(xhr.responseJSON ?? xhr.responseText)) {
          this.__handleKnxdOutage(xhr.responseJSON ?? xhr.responseText);
          return;
        }

        // ignore error when connection is irrelevant
        if (this.running && xhr.readyState !== 4 && !this.doRestart && xhr.status !== 0) {
          let readyState = 'UNKNOWN';
          switch (xhr.readyState) {
            case 0:
              readyState = 'UNINITIALIZED';
              break;
            case 1:
              readyState = 'LOADING';
              break;
            case 2:
              readyState = 'LOADED';
              break;
            case 3:
              readyState = 'INTERACTIVE';
              break;
            case 4:
              readyState = 'COMPLETED';
              break;
          }

          this.error('Error! Type: "' + str + '" ExceptionObject: "' + excptObj + '" readyState: ' + readyState);

          this.client.setConnected(false);
        }
      }
    }),

    /**
     * manipulates the header of the current ajax query before it will
     * be sent to the server
     *
     * @param xhr {Object} the native XHR object
     *
     */
    beforeSend(xhr) {
      for (const headerName in this.resendHeaders) {
        if (this.resendHeaders[headerName] !== undefined) {
          xhr.setRequestHeader(headerName, this.resendHeaders[headerName]);
        }
      }
      for (const headerName in this.headers) {
        if (this.headers[headerName] !== undefined) {
          xhr.setRequestHeader(headerName, this.headers[headerName]);
        }
      }
    },

    /**
     * read the header values of a response and stores them to the
     * resendHeaders array
     */
    readResendHeaderValues() {
      for (const headerName in this.resendHeaders) {
        this.resendHeaders[headerName] = this.xhr.getResponseHeader(headerName);
      }
    },

    /**
     * Check if the connection is still running.
     *
     * @return {Boolean} true if the transport is actively running
     */
    isConnectionRunning() {
      return this.running === true;
    },

    /**
     * Restart the read request, e.g. when the watchdog kicks in
     *
     * @param doFullReload {Boolean} reload all data and not only restart connection
     */
    restart(doFullReload) {
      if (doFullReload) {
        this.lastIndex = -1; // reload all data
      }
      this.doRestart = true;
      this.abort();
      this.handleRead(); // restart
      this.doRestart = false;
    },

    /**
     * Abort the read request properly
     *
     */
    abort() {
      this.watchdog.stop();
      this.__clearTimers();
      if (this.xhr && this.xhr.abort) {
        this.xhr.abort();
        this.xhr = null;

        if (this.client.backend && this.client.backend.hooks.onClose) {
          this.client.backend.hooks.onClose.bind(this);
        }
      }
    }
  },

  /*
  ******************************************************
    DESTRUCT
  ******************************************************
  */
  destruct() {
    // Remove the visibility change listener to prevent leaks
    if (this.__visibilityHandler) {
      document.removeEventListener('visibilitychange', this.__visibilityHandler);
      this.__visibilityHandler = null;
    }

    this.watchdog.stop();
    this.__clearTimers();
    if (this.xhr && this.xhr.abort) {
      this.xhr.abort();
      this.xhr = null;
    }
  }
});
