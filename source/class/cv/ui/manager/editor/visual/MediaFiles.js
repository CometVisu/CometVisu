/* MediaFiles.js
 *
 * copyright (c) 2026, Christian Mayer and the CometVisu contributors.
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
 * Access to the files in the media folder that can be loaded by the config, see <code>cv-loader</code>.
 *
 * @since 0.13.0
 */
qx.Class.define('cv.ui.manager.editor.visual.MediaFiles', {
  type: 'static',

  /*
  ***********************************************
    STATICS
  ***********************************************
  */
  statics: {
    FOLDER: 'media',

    // file extension of each type of cv-loader
    SUFFIXES: {
      css: '.css',
      js: '.js',
      templates: '.xml'
    },

    __uploadManager: null,
    // the upload that is currently running
    __pending: null,

    /**
     * @param type {String} type of the cv-loader
     * @return {String[]} allowed file extensions, all of them if the type is not known
     */
    getSuffixes(type) {
      return this.SUFFIXES[type] ? [this.SUFFIXES[type]] : Object.values(this.SUFFIXES);
    },

    /**
     * @param name {String} name of a file
     * @param type {String} type of the cv-loader
     * @return {Boolean} true if the file can be used for this type
     */
    isAllowed(name, type) {
      return this.getSuffixes(type).some(suffix => name.toLowerCase().endsWith(suffix));
    },

    /**
     * @param path {String} path of a file in the config folder, e.g. media/example.css
     * @return {String} URL the visu can load it with
     */
    getUrl(path) {
      return 'resource/config/' + path.split('/').map(part => encodeURIComponent(part)).join('/');
    },

    /**
     * Ask the backend for the files in the media folder and its sub folders
     * @param type {String} type of the cv-loader
     * @return {Promise<String[]>} paths of the files, e.g. media/example.css
     */
    list(type) {
      return new Promise((resolve, reject) => {
        cv.io.rest.Client.getFsClient().readSync({ path: this.FOLDER, recursive: true }, (err, content) => {
          if (err) {
            if (err.status === 404) {
              // it is created with the first upload
              resolve([]);
            } else {
              reject(new Error(typeof err === 'string' ? err : `${err.status} ${err.statusText}`));
            }
            return;
          }
          const files = [];
          const collect = (entries, folder) => {
            for (const { name, type: entryType, children, readable } of entries) {
              const path = folder + '/' + name;
              if (entryType === 'dir') {
                collect(children || [], path);
              } else if (readable && this.isAllowed(name, type)) {
                files.push(path);
              }
            }
          };
          collect(content || [], this.FOLDER);
          resolve(files.sort((a, b) => a.localeCompare(b)));
        });
      });
    },

    /**
     * Let the user choose a file of the own device
     * @param type {String} type of the cv-loader
     * @param callback {Function} called with the {File}
     */
    chooseLocalFile(type, callback) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = this.getSuffixes(type).join(',');
      input.addEventListener('change', () => {
        if (input.files.length > 0) {
          callback(input.files[0]);
        }
      });
      input.click();
    },

    /**
     * Upload a file to the media folder. The user is asked before an existing file is replaced, and is informed about
     * errors.
     * @param file {File}
     * @param callback {Function} called with the path when the file has been uploaded
     */
    upload(file, callback) {
      if (!this.__uploadManager) {
        const folder = new cv.ui.manager.model.FileItem(this.FOLDER);
        folder.setType('dir');
        this.__uploadManager = new cv.ui.manager.upload.UploadMgr();
        this.__uploadManager.setFolder(folder);
        qx.event.message.Bus.subscribe('cv.manager.file', this._onFileEvent, this);
      }
      this.__pending = { path: this.FOLDER + '/' + file.name, callback };
      this.__uploadManager.uploadFile(file);
    },

    _onFileEvent(ev) {
      const { action, path } = ev.getData();
      const pending = this.__pending;
      if (pending && action === 'uploaded' && path === pending.path) {
        this.__pending = null;
        pending.callback(path);
      }
    }
  }
});
