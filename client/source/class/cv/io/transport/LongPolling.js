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
    /** @type {Function|null} */
    __visibilityHandler: null,
    /** time (ms) when the page became hidden, 0 while it is visible */
    __hiddenAt: 0,

    /** Maximum retry counter value to prevent unbounded growth
     * when the tab is backgrounded for extended periods. */
    MAX_RETRY_COUNTER: 10,

    /** Base delay (ms) for retrying after a temporary backend error. */
    TEMPORARY_RETRY_BASE_DELAY: 1000,

    /** Maximum delay (ms) between retries after a temporary backend error.
     * Temporary errors never give up, they always retry until the backend
     * recovers, just less often while it stays unavailable. */
    TEMPORARY_RETRY_MAX_DELAY: 60000,

    /** Only restart the connection on visibilitychange when the page was
     * hidden at least this long (ms). A short tab switch does not harm the
     * running long-poll; aborting it would just occupy a backend worker. */
    VISIBILITY_RESTART_THRESHOLD: 30000,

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
      if (document.visibilityState === 'hidden') {
        this.__hiddenAt = Date.now();
        return;
      }
      if (document.visibilityState === 'visible' && this.running) {
        const hiddenFor = this.__hiddenAt ? Date.now() - this.__hiddenAt : 0;
        this.__hiddenAt = 0;
        if (hiddenFor >= this.VISIBILITY_RESTART_THRESHOLD) {
          this.info(`Page became visible after ${Math.round(hiddenFor / 1000)} s - restarting connection`);
          this.restart();
        } else {
          // short tab switch: keep the running long-poll instead of aborting it
          this.debug('Page became visible - keeping the running connection');
        }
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
        // Backend returned an error response (e.g. {"error":"Read failed"}).
        // This is a temporary condition that heals itself once the backend recovers.
        this.error('Backend error: ' + json.error, JSON.stringify(json));
        this.__scheduleTemporaryRetry(json);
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
        if (this.retryServerErrorCounter > 0) {
          this.client.showError(cv.io.Client.ERROR_CODES.BACKEND_ERROR, null); // clear self-healing notification
        }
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
        if (this.retryServerErrorCounter > 0) {
          this.client.showError(cv.io.Client.ERROR_CODES.BACKEND_ERROR, null); // clear self-healing notification
        }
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
     * Extract a readable error detail from a temporary backend failure.
     * @param status {Number} HTTP status
     * @param response {Object|String} response body
     * @return {Object} error information for the self-healing notification
     */
    __getTemporaryErrorDetail(status, response) {
      let detail = response;
      if (typeof detail === 'string') {
        try {
          detail = JSON.parse(detail);
        } catch (e) {
          // not JSON, keep the raw text below
        }
      }
      if (!detail || typeof detail !== 'object') {
        detail = { error: `HTTP ${status} (temporarily unavailable)` };
      }
      return detail;
    },

    /**
     * Delay for the next retry after a temporary backend error. Uses a
     * capped exponential backoff with jitter so that many panels (e.g. in a
     * hotel) do not retry in sync.
     * @param attempt {Number} number of the current attempt, starting at 1
     * @return {Number} delay in ms
     */
    __getTemporaryRetryDelay(attempt) {
      const exponent = Math.min(Math.max(attempt - 1, 0), 6);
      const delay = Math.min(
        this.TEMPORARY_RETRY_MAX_DELAY,
        this.TEMPORARY_RETRY_BASE_DELAY * Math.pow(2, exponent)
      );
      return delay + Math.floor(Math.random() * this.TEMPORARY_RETRY_BASE_DELAY);
    },

    /**
     * Schedule another read after a temporary backend error. Temporary errors
     * always self-heal: the retries continue with a capped backoff until the
     * backend answers again. A full read (t=0) is used so that no message or
     * value is missed while the connection was not working.
     * @param detail {Object} error information shown in the self-healing notification
     */
    __scheduleTemporaryRetry(detail) {
      if (!this.running || this.isDisposed()) {
        return;
      }
      this.retryServerErrorCounter = Math.min(this.retryServerErrorCounter + 1, 1000);
      const delay = this.__getTemporaryRetryDelay(this.retryServerErrorCounter);
      this.client.setDataReceived(false);
      if (this.retryServerErrorCounter >= 2) {
        // show a self-healing notification (it is removed again on the next successful read)
        this.client.showError(cv.io.Client.ERROR_CODES.BACKEND_ERROR, detail);
      }
      this.info(`temporary backend error - retry ${this.retryServerErrorCounter} in ${delay} ms`);
      if (!this.watchdog.isActive()) {
        this.watchdog.start(5);
      }
      this.watchdog.ping();
      this.__planRestart(() => {
        if (!this.running || this.isDisposed()) {
          return;
        }
        this.__startReading();
        this.watchdog.ping(true);
      }, delay);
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

        // Temporary server problem (e.g. no free backend worker for the
        // long-poll or the backend is restarting). Retry until it recovers.
        if ([408, 444, 499, 502, 503, 504].indexOf(status) >= 0) {
          req.serverErrorHandled = true;
          this.__scheduleTemporaryRetry(this.__getTemporaryErrorDetail(status, req.getResponse()));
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

        // Temporary server problem, see the qooxdoo variant above.
        if (this.running && [408, 444, 499, 502, 503, 504].indexOf(xhr.status) >= 0) {
          this.__scheduleTemporaryRetry(this.__getTemporaryErrorDetail(xhr.status, xhr.responseJSON ?? xhr.responseText));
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
