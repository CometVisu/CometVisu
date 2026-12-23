/* Provider.js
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
 * Wrapper class for all data providers.
 * @ignore(Element)
 */
qx.Class.define('cv.ui.manager.editor.data.Provider', {
  extend: qx.core.Object,
  type: 'singleton',

  /*
  ***********************************************
    CONSTRUCTOR
  ***********************************************
  */
  construct() {
    super();
    this.__cache = {};
    this._client = cv.io.rest.Client.getDataProviderClient();
  },

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    Config: {
      address: {
        '#text': {
          cache: true,
          userInputAllowed: true,
          grouped: true,
          method: 'getAddresses'
        }
      },

      rrd: {
        '#text': {
          cache: true,
          userInputAllowed: true,
          method: 'getRrds'
        }
      },

      influx: {
        measurement: {
          cache: false,
          live: true,
          userInputAllowed: false,
          method: 'getInfluxDBs'
        },

        field: {
          cache: false,
          live: true,
          userInputAllowed: false,
          method: 'getInfluxDBFields'
        }
      },

      tag: {
        key: {
          cache: false,
          live: true,
          userInputAllowed: false,
          method: 'getInfluxDBTags'
        },

        value: {
          cache: false,
          live: true,
          userInputAllowed: false,
          method: 'getInfluxDBValues'
        }
      },

      icon: {
        name: {
          cache: false,
          live: true,
          userInputAllowed: false,
          method: 'getIcons'
        }
      },

      plugin: {
        name: {
          cache: true,
          userInputAllowed: false,
          method: 'getPlugins'
        }
      },

      pages: {
        design: {
          method: 'getDesigns',
          cache: true,
          userInputAllowed: false
        }
      },

      // wildcard: will match ANY elements attribute (lower prio than an exact element-attribute-match)
      '*': {
        rrd: {
          method: 'getRrds',
          cache: true,
          userInputAllowed: true
        },

        ga: {
          method: 'getAddresses',
          cache: true,
          userInputAllowed: true,
          grouped: true
        },

        transform: {
          method: 'getTransforms',
          cache: true,
          userInputAllowed: false
        }
      }
    },

    get: function (id, ...args) {
      const instance = cv.ui.manager.editor.data.Provider.getInstance();
      const format = 'dp';
      const [element, attribute] = id.split('@');
      let config = null;
      if (this.Config[element] && this.Config[element][attribute]) {
        config = this.Config[element][attribute];
      } else if (this.Config['*'][attribute]) {
        config = this.Config['*'][attribute];
      }
      if (config) {
        const conf = {};
        if (config.live) {
          conf.getLive = qx.lang.Function.curry(instance[config.method], format, config).bind(instance);
        } else {
          args.unshift(config);
          args.unshift(format);
          conf.data = instance[config.method].apply(instance, args);
        }
        return Object.assign(conf, config);
      }
      return null;
    }
  },

  /*
  ***********************************************
    MEMBERS
  ***********************************************
  */
  members: {
    __cache: null,

    _getFromCache(cacheId) {
      return this.__cache[cacheId];
    },

    __clearFromCache(cacheId) {
      if (!cacheId) {
        this.__cache = {};
      } else {
        delete this.__cache[cacheId];
      }
    },

    _addToCache(cacheId, data) {
      this.__cache[cacheId] = data;
    },

    /**
     * Returns the available design names as array of suggestions.
     * @param format
     * @param config
     * @param structure {String} pure (default) or tile
     * @returns {Array} suggestions
     */
    getDesigns(format, config, structure) {
      if (!structure) {
        structure = 'pure';
      }
      const designs = cv.Config.designStructureMap[structure] || [];
      if (format === 'dp') {
        return designs.map(function (designName) {
          return {
            label: designName,
            value: designName
          };
        });
      }
      return designs.map(function (designName) {
        return {
          label: designName,
          insertText: designName,
          kind: window.monaco.languages.CompletionItemKind.EnumMember
        };
      });
    },

    /**
     * @param cacheId {String}
     * @param rpc {String|Function} rpcname to use with this._client or function to call
     * @param rpcContext {Object} rpc context
     * @param args {Array} rpc arguments
     * @param converter {Function} converter that converts the response to suggestions for the text editor
     * @param converterContext {Object} context fot the converter function
     * @param cache
     * @returns {Promise<any>}
     * @private
     */
    __getData(cacheId, rpc, rpcContext, args, converter, converterContext, cache) {
      const cached = cache ? this._getFromCache(cacheId) : null;
      if (cached) {
        return Promise.resolve(converter.call(converterContext || this, cached));
      }
      return new Promise(
        function (resolve, reject) {
          const handleResponse = function (err, res) {
            if (err) {
              reject(err);
            } else if (typeof res === 'string' && res.startsWith('Error:')) {
              qx.log.Logger.error(this, res);
              resolve(converter.call(converterContext || this, []));
            } else {
              if (cache) {
                // cache the raw values not the converted ones
                this._addToCache(cacheId, res);
              }
              resolve(converter.call(converterContext || this, res));
            }
          };
          if (!args) {
            args = [handleResponse, this];
          } else {
            args.push(handleResponse);
            args.push(this);
          }
          if (qx.lang.Type.isString(rpc)) {
            this._client[rpc].apply(rpcContext || this._client, args);
          } else if (qx.lang.Type.isFunction(rpc)) {
            rpc.apply(rpcContext, args);
          }
        }.bind(this)
      );
    },

    __getFromUrl(url, client, converter, cache) {
      let cached = cache ? this._getFromCache(url) : null;
      if (cached) {
        if (converter) {
          cached = converter.call(client, cached);
        }
        return Promise.resolve(cached);
      }
      return new Promise(
        function (resolve, reject) {
          const xhr = new qx.io.request.Xhr(url);
          client.authorize(xhr);
          xhr.set({
            accept: 'application/json'
          });

          xhr.addListener('success', ev => {
            let data = ev.getTarget().getResponse();
            if (cache) {
              this._addToCache(url, data);
            }
            if (converter) {
              data = converter.call(client, data);
            }
            resolve(data);
          });
          // also fired when there is no answer at all, or none that can be read
          xhr.addListener('fail', () => reject(new Error(`request failed: ${url} (${xhr.getStatus()})`)));
          xhr.send();
        }.bind(this)
      );
    },

    /**
     * Things are no addresses that can be written, but their status can be shown and used in conditions
     * @param backend {cv.io.IClient?} default is the default backend of the manager
     * @return {Promise<Map>} name of the group => entries like those of the addresses. It is empty if the backend has no
     *   things, or if it only shows them to other users.
     */
    async getThings(backend) {
      const client = backend || cv.io.BackendConnections.getClient();
      if (!client || !client.hasProvider('things')) {
        return {};
      }
      try {
        return await this.__getFromUrl(
          client.getProviderUrl('things'),
          client,
          client.getProviderConvertFunction('things', 'dp'),
          true
        );
      } catch (e) {
        this.debug(e);
        return {};
      }
    },

    /**
     * @param format {String} 'dp' or 'monaco'
     * @param config {Map?}
     * @param backend {String|cv.io.IClient?} name of the backend, or its client if that one is not known by the manager
     * @return {Promise<Map|Map[]>}
     */
    getAddresses(format, config, backend) {
      const client =
        backend && typeof backend === 'object' ? backend : cv.io.BackendConnections.getClient(backend);
      if (!config) {
        config = { cache: true };
      }
      if (client && client.hasProvider('addresses')) {
        const url = client.getProviderUrl('addresses');
        if (url) {
          return this.__getFromUrl(url, client, client.getProviderConvertFunction('addresses', format), config.cache);
        }
        return client.getProviderData('addresses', format);
      } 
      return this.__getData(
        'addresses',
        'addressesSync',
        null,
        [],
        format === 'dp' ? this._parseDpResponseForEditor : this._parseAddressesForMonaco,
        this,
        config.cache
      );
    },

    getRrds(format, config) {
      const client = cv.io.BackendConnections.getClient();
      if (!config) {
        config = { cache: true };
      }
      if (client && client.hasProvider('rrd')) {
        return this.__getFromUrl(
          client.getProviderUrl('rrd'),
          client,
          client.getProviderConvertFunction('rrd', format),
          config.cache
        );
      }
      return this.__getData(
        'rrds',
        'rrdsSync',
        null,
        [],
        format === 'dp' ? this._parseDpResponseForEditor : this._parseDpResponseForMonaco,
        this,
        config.cache
      );
    },

    getInfluxDBs(format, config, element) {
      const args = this.__getInfluxArgs(element, false);
      return this.__getData(
        'influxdbs',
        'influxdbsSync',
        null,
        args,
        format === 'dp' ? this._parseDpResponseForEditor : this._parseDpResponseForMonaco,
        this,
        config.cache
      );
    },

    __getInfluxArgs(element, withMeasurement) {
      const args = [];
      if (element.hasAttribute('authentication')) {
        args.push({ auth: element.getAttribute('authentication') });
      }
      if (withMeasurement) {
        let influx = element;
        // walk the tree to get the selected data source in the influx element
        while (influx.nodeName !== 'influx') {
          influx = influx.parentElement;
          if (undefined === influx) {
            // this safety measure can not happen without a bug somewhere!
            throw new Error();
          }
        }
        args.push({ measurement: element.getAttribute('measurement') });
      }
      return args;
    },

    getInfluxDBFields(format, config, element) {
      try {
        const args = this.__getInfluxArgs(element, true);
        return this.__getData(
          'influxdbfields|' + args.measurement + '|' + args.auth,
          'influxdbfieldsSync',
          null,
          args,
          format === 'dp' ? this._parseDpResponseForEditor : this._parseDpResponseForMonaco,
          this,
          config.cache
        );
      } catch (e) {
        return [];
      }
    },

    __getInfluxDBTags(format, config, element, converter) {
      try {
        const args = this.__getInfluxArgs(element, true);
        return this.__getData(
          'influxdbtags|' + args.measurement + '|' + args.auth,
          'influxdbtagsSync',
          null,
          args,
          converter,
          this,
          config.cache
        );
      } catch (e) {
        return [];
      }
    },

    getInfluxDBTags(format, config, element) {
      return this.__getInfluxDBTags(format, config, element, function (res) {
        if (format === 'monaco') {
          return Object.keys(res).map(function (x) {
            return {
              label: x,
              insertText: x,
              kind: window.monaco.languages.CompletionItemKind.EnumMember
            };
          });
        }
        return Object.keys(res).map(function (x) {
          return { value: x, label: x };
        });
      });
    },

    getInfluxDBValues(format, config, element, tag) {
      return this.__getInfluxDBTags(format, config, element, function (res) {
        if (res === null || !(element.attributes.key in res)) {
          return [];
        }
        if (format === 'monaco') {
          return res[tag].map(function (x) {
            return {
              label: x,
              insertText: x,
              kind: window.monaco.languages.CompletionItemKind.EnumMember
            };
          });
        }
        return res[tag].map(function (x) {
          return {
            label: x,
            value: x
          };
        });
      });
    },

    _parseAddressesForMonaco(data) {
      return this._parseDpResponseForMonaco(Object.values(data).flat());
    },

    _parseDpResponseForMonaco(data) {
      return this.__parseDpResponse(data, 'monaco');
    },

    _parseDpResponseForEditor(data) {
      return this.__parseDpResponse(data, 'dp');
    },

    __parseDpResponse(data, format) {
      const target = [];
      if (!format || format === 'monaco') {
        data.forEach(function (entry) {
          target.push({
            label: entry.label,
            insertText: entry.value,
            kind: window.monaco.languages.CompletionItemKind.EnumMember
          });
        }, this);
      } else if (format === 'dp') {
        return data || [];
      }
      return target;
    },

    getMediaFiles(format, config, typeFilter) {
      const fsClient = cv.io.rest.Client.getFsClient();
      return this.__getData(
        'media',
        fsClient.readSync,
        fsClient,
        [{ path: 'media', recursive: true }],
        function (res) {
          return res
            .filter(function (file) {
              return !typeFilter || file.name.endsWith('.' + typeFilter);
            })
            .map(function (file) {
              const path = file.parentFolder + file.name;
              return {
                label: path,
                insertText: path,
                kind: window.monaco.languages.CompletionItemKind.EnumMember
              };
            });
        },
        this,
        config.cache
      );
    },

    /**
     * Returns the list of available transformations as suggestion entry array.
     * @param format
     * @param config
     * @returns {Array}
     */
    getTransforms(format, config) {
      if (!format) {
        format = 'monaco';
      }
      const cacheId = 'transforms|' + format;
      const useCache = !config || config.cache === true;
      const cached = useCache ? this._getFromCache(cacheId) : null;
      if (cached) {
        return cached;
      }
      const transforms = [];
      Object.keys(cv.Transform.registry).forEach(function (key) {
        const entry = cv.Transform.registry[key];
        let suggestion;
        if (format === 'dp') {
          suggestion = {
            label: entry.name + ' [' + key + ']',
            value: key
          };
        } else {
          suggestion = {
            label: key,
            insertText: key,
            kind: window.monaco.languages.CompletionItemKind.EnumMember
          };

          if (
            entry.lname &&
            Object.prototype.hasOwnProperty.call(entry.lname, qx.locale.Manager.getInstance().getLanguage())
          ) {
            suggestion.detail = entry.lname[qx.locale.Manager.getInstance().getLanguage()];
          }
        }
        transforms.push(suggestion);
      }, this);
      if (useCache) {
        this._addToCache(cacheId, transforms);
      }
      return transforms;
    },

    /**
     * Returns the plugin names (all defined parts staring with 'plugin-')
     * @param format
     * @param config
     * @returns {Array}
     */
    getPlugins(format, config) {
      if (!format) {
        format = 'monaco';
      }
      const useCache = !config || config.cache === true;
      const cacheId = 'plugins|' + format;
      const cached = useCache ? this._getFromCache(cacheId) : null;
      if (cached) {
        return cached;
      }
      const plugins = [];
      const qxParts = qx.io.PartLoader.getInstance().getParts();
      Object.keys(qxParts).forEach(function (partName) {
        if (partName.startsWith('plugin-')) {
          const pluginName = partName.substring(7);
          if (format === 'dp') {
            plugins.push({
              label: pluginName,
              value: pluginName
            });
          } else {
            plugins.push({
              label: pluginName,
              insertText: pluginName,
              kind: window.monaco.languages.CompletionItemKind.EnumMember
            });
          }
        }
      }, this);
      if (useCache) {
        this._addToCache(cacheId, plugins);
      }
      return plugins;
    },

    /**
     *
     * @param {String} format
     * @param {Map?} config
     * @param {Element?} element
     * @returns {Array} array with icon definitions
     */
    getIcons(format, config, element) {
      if (!format) {
        format = 'monaco';
      }
      const useCache = !config || config.cache === true;
      const cacheId = 'icons|' + format;
      const cached = useCache ? this._getFromCache(cacheId) : null;
      if (cached) {
        return cached;
      }
      let icons;
      const iconHandler = cv.IconHandler.getInstance();
      if (format === 'monaco') {
        // do not use icons from config when we can query them ourselves
        icons = Object.keys(cv.IconConfig.DB)
          .filter(name => !element || cv.IconConfig.DB[name].source !== 'config')
          .map(function (iconName) {
            return {
              label: iconName,
              insertText: iconName,
              kind: window.monaco.languages.CompletionItemKind.EnumMember
            };
          });
      } else if (format === 'dp') {
        // dataprovider format
        // do not use icons from config when we can query them ourselves
        icons = Object.keys(cv.IconConfig.DB)
          .filter(name => !element || cv.IconConfig.DB[name].source !== 'config')
          .map(function (iconName) {
            return {
              label: iconName,
              value: iconName,
              icon: iconHandler.getIconSource(iconName)
            };
          });
      }
      if (element) {
        if (element instanceof Element) {
          element.ownerDocument.querySelectorAll('pages > meta > icons > icon-definition').forEach(icon => {
            const iconName = icon.getAttribute('name');
            if (format === 'monaco') {
              icons.push({
                label: iconName,
                insertText: iconName,
                kind: window.monaco.languages.CompletionItemKind.EnumMember
              });
            } else if (format === 'dp') {
              icons.push({
                label: iconName,
                value: iconName,
                icon: icon.getAttribute('uri')
              });
            }
          });
        } else if (typeof element === 'string') {
          const matches = element.match(/<icon-definition.+>/gm);
          const template = document.createElement('template');
          matches.forEach(match => {
            template.innerHTML = match;
            const icon = template.content.firstElementChild;
            const iconName = icon.getAttribute('name');
            if (format === 'monaco') {
              icons.push({
                label: iconName,
                insertText: iconName,
                kind: window.monaco.languages.CompletionItemKind.EnumMember
              });
            } else if (format === 'dp') {
              icons.push({
                label: iconName,
                value: iconName,
                icon: icon.getAttribute('uri')
              });
            }
          });
        }
      }
      if (useCache) {
        this._addToCache(cacheId, icons);
      }
      return icons;
    }
  },

  /*
  ***********************************************
    DESTRUCTOR
  ***********************************************
  */
  destruct() {
    this.__cache = null;
  }
});
