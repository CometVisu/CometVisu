/* SourceCode-spec.js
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
 * 59 Temple Place - Suite 330, Boston, MA 02111-1307, USA
 */

/**
 * Editors that show source code, with a replacement of the Monaco editor that is not available in all test environments
 */
describe('the source code editors', () => {
  let appRoot;
  let oldMonaco;
  let models;
  let editors;
  let files;
  let widget;
  let client;

  beforeAll(async () => {
    await cv.TemplateEngine.getInstance().loadParts(['manager']);
    // still running after the tests, when its elements are already removed
    spyOn(qx.bom.webfonts.Validator.prototype, 'validate');
    qx.theme.manager.Meta.getInstance().setTheme(cv.theme.Dark);
  });

  const createModel = (value, language, uri) => {
    if (typeof value !== 'string') {
      // same as the original one
      throw new Error('Illegal argument');
    }
    const listeners = [];
    const model = {
      uri,
      language,
      disposed: false,
      markers: [],
      getValue: () => value,
      setValue(newValue) {
        if (typeof newValue !== 'string') {
          throw new Error('Illegal argument');
        }
        value = newValue;
        listeners.forEach(callback => callback());
      },
      getLanguageId: () => language,
      getLineCount: () => value.split('\n').length,
      updateOptions: () => {},
      onDidChangeContent: callback => listeners.push(callback),
      onDidChangeDecorations: callback => (model.updateMarkers = callback),
      dispose() {
        model.disposed = true;
        listeners.length = 0;
      }
    };
    models.push(model);
    return model;
  };

  const createEditor = (element, options) => {
    let model = null;
    const listeners = [];
    const editor = {
      element,
      options,
      disposed: false,
      setModel(newModel) {
        model = newModel;
        if (model && model.onDidChangeContent) {
          model.onDidChangeContent(() => model === newModel && listeners.forEach(callback => callback()));
        }
      },
      getModel: () => model,
      getValue: () => (model ? model.getValue() : ''),
      setValue: value => model.setValue(value),
      getScrollTop: () => 0,
      layout: jasmine.createSpy('layout'),
      trigger: jasmine.createSpy('trigger'),
      updateOptions: newOptions => Object.assign(options, newOptions),
      onDidChangeModelContent: callback => listeners.push(callback),
      onDidFocusEditorWidget: () => {},
      onDidDispose: () => {},
      dispose() {
        editor.disposed = true;
        listeners.length = 0;
      }
    };
    editors.push(editor);
    return editor;
  };

  const createMonaco = () => ({
    MarkerSeverity: { Warning: 4, Error: 8 },
    Uri: { parse: uri => uri },
    editor: {
      create(element, options) {
        const editor = createEditor(element, options);
        editor.setModel(createModel('', 'plaintext', null));
        return editor;
      },
      createDiffEditor(element, options) {
        const editor = createEditor(element, options);
        editor.getModifiedEditor = () => ({ getValue: () => editor.getModel().modified.getValue() });
        return editor;
      },
      createModel,
      getModel: uri => models.find(model => model.uri === uri && !model.disposed) || null,
      getModelMarkers: ({ resource }) => models.find(model => model.uri === resource).markers,
      setModelMarkers: () => {}
    },
    languages: {
      getLanguages: () => [{ id: 'css', extensions: ['.css'] }, { id: 'xml', extensions: ['.xml'] }, { id: 'php', extensions: ['.php'] }],
      registerCompletionItemProvider: jasmine.createSpy('registerCompletionItemProvider')
    },
    json: { jsonDefaults: { setDiagnosticsOptions: jasmine.createSpy('setDiagnosticsOptions') } },
    typescript: { javascriptDefaults: { addExtraLib: jasmine.createSpy('addExtraLib') } }
  });

  beforeEach(() => {
    const container = document.body.appendChild(document.createElement('div'));
    container.style.cssText = 'width: 600px; height: 400px';
    appRoot = new qx.ui.root.Inline(container, true, true);
    appRoot.setLayout(new qx.ui.layout.Canvas());
    spyOn(qx.core.Init.getApplication(), 'getRoot').and.returnValue(appRoot);
    oldMonaco = window.monaco;
    models = [];
    editors = [];
    files = [];
    widget = null;
    window.monaco = createMonaco();
    client = { addListener: () => {}, removeListener: () => {} };
    ['readSync', 'updateSync', 'createSync'].forEach(name => (client[name] = jasmine.createSpy(name)));
    spyOn(cv.io.rest.Client, 'getFsClient').and.returnValue(client);
    const worker = cv.ui.manager.editor.Worker.getInstance();
    ['open', 'close', 'contentChanged', 'setEditor'].forEach(name => spyOn(worker, name));
    ['info', 'error'].forEach(name => spyOn(cv.ui.manager.snackbar.Controller, name));
  });

  afterEach(function () {
    widget && widget.destroy();
    files.forEach(file => file.dispose());
    const node = appRoot.getContentElement().getDomElement();
    appRoot.destroy();
    this.flushDisposeQueue();
    qx.html.Element.flush();
    node.remove();
    window.monaco = oldMonaco;
    cv.ui.manager.editor.Source.MONACO_EXTENSION_REGEX = null;
  });

  const show = newWidget => {
    widget = newWidget;
    appRoot.add(widget, { edge: 0 });
    qx.ui.core.queue.Manager.flush();
    return widget;
  };
  const createFile = (name, content = null) => {
    const file = new cv.ui.manager.model.FileItem(name, '/', null);
    file.set({ type: 'file', readable: true, writeable: true, content });
    files.push(file);
    return file;
  };
  const OLD_CONFIG =
    '<pages lib_version="7" design="pure"><meta><plugins><plugin name="gweather"/></plugins></meta><page name="Start"/></pages>';

  describe('text editor', () => {
    let editor;
    let schemaRequest;

    beforeEach(() => {
      spyOn(qx.io.request, 'Xhr').and.callFake(function (url) {
        schemaRequest = { url, set: () => {}, send: () => {} };
        schemaRequest.addListenerOnce = (type, callback) =>
          (schemaRequest.answer = data => callback({ getTarget: () => ({ getResponse: () => data }) }));
        return schemaRequest;
      });
      editor = new cv.ui.manager.editor.Source();
    });

    it('should show a file as soon as it is visible', () => {
      const file = createFile('visu_config_a.xml', '<pages/>');
      editor.setFile(file);

      expect(editors.length).toBe(0);
      show(editor);

      expect(editors.length).toBe(1);
      expect(editor.getCurrentContent()).toBe('<pages/>');
      expect(editors[0].getModel().language).toBe('xml');
      expect(editors[0].options.readOnly).toBeFalse();
      schemaRequest.answer({ type: 'object' });
      const [{ schemas }] = window.monaco.json.jsonDefaults.setDiagnosticsOptions.calls.mostRecent().args;

      expect(schemas[0].schema).toEqual({ type: 'object' });
      expect(schemas[0].fileMatch).toEqual(['hidden.php']);
    });

    it('should keep the changes of the files', () => {
      const first = createFile('a.css', 'a {}');
      const second = createFile('b.css');
      second.setWriteable(false);
      const worker = cv.ui.manager.editor.Worker.getInstance();
      show(editor);
      editor.setFile(first);
      editors[0].setValue('a { color: red }');

      expect(worker.contentChanged.calls.mostRecent().args).toEqual([first, 'a { color: red }']);
      editor.setFile(second);

      // not loaded yet
      expect(editor.getCurrentContent()).toBe('');
      const [, callback, context] = client.readSync.calls.mostRecent().args;
      callback.call(context, null, { test: 1 });

      expect(worker.close).toHaveBeenCalledWith(first);
      expect(JSON.parse(editor.getCurrentContent())).toEqual({ test: 1 });
      expect(editors[0].options.readOnly).toBeTrue();
      expect(editor.getFileContent(first)).toBe('a { color: red }');
      editor.setFile(first);

      expect(editor.getCurrentContent()).toBe('a { color: red }');
      expect(editor.getFileContent(createFile('c.css'))).toBeNull();
    });

    it('should not mix up files with the same content', () => {
      const [first, second] = ['a.css', 'b.css'].map(name => createFile(name, 'a {}'));
      show(editor);
      editor.setFile(first);
      editor.setFile(second);
      editors[0].setValue('b {}');

      expect(editor.getFileContent(first)).toBe('a {}');
      expect(editor.getFileContent(second)).toBe('b {}');
    });

    it('should show the content that has been changed by someone else', () => {
      const file = createFile('a.css', 'a {}');
      show(editor);
      editor.setFile(file);
      qx.event.message.Bus.dispatchByName(file.getBusTopic(), { type: 'fsContentChanged', data: 'b {}' });

      expect(editor.getCurrentContent()).toBe('b {}');
    });

    it('should maintain the state of the file', () => {
      const file = createFile('a.css', 'a {}');
      show(editor);
      editor.setFile(file);
      const model = editors[0].getModel();
      const getState = severities => {
        model.markers = severities.map(severity => ({ severity }));
        model.updateMarkers();
        return [file.isValid(), file.getHasWarnings()];
      };

      expect(getState([4])).toEqual([true, true]);
      expect(getState([4, 8])).toEqual([false, true]);
      expect(getState([])).toEqual([true, false]);
    });

    it('should handle the actions', () => {
      const paste = spyOn(cv.ui.manager.editor.AbstractEditor, 'pasteIntoEditor');
      show(editor);
      ['cut', 'copy', 'undo', 'redo', 'paste', 'unknown'].forEach(name => editor.handleAction(name));

      expect(editors[0].trigger.calls.allArgs().map(([, name]) => name)).toEqual([
        'editor.action.clipboardCutAction',
        'editor.action.clipboardCopyAction',
        'undo',
        'redo'
      ]);
      expect(paste).toHaveBeenCalledOnceWith(editors[0]);
      const file = createFile('a.css', 'a {}');
      editor.setFile(file);
      editors[0].setValue('b {}');
      file.setModified(true);
      editor.handleAction('save');

      expect(client.updateSync.calls.mostRecent().args[1]).toBe('b {}');
    });

    it('should upgrade a config', () => {
      show(editor);
      editor.setHandlerOptions({ upgradeVersion: true });
      editor.setFile(createFile('visu_config_a.xml', OLD_CONFIG));

      expect(editor.getCurrentContent()).toContain(`lib_version="${cv.Version.LIBRARY_VERSION_PURE}"`);
      spyOn(editor, 'error');
      editor.setFile(createFile('visu_config_b.xml', '<pages'));

      expect(editor.error).toHaveBeenCalledTimes(1);
      expect(editor.getCurrentContent()).toBe('<pages');
      const readOnly = createFile('visu_config_c.xml', OLD_CONFIG);
      readOnly.setWriteable(false);
      editor.setFile(readOnly);

      expect(cv.ui.manager.snackbar.Controller.error).toHaveBeenCalledTimes(1);
      expect(editor.getCurrentContent()).toBe(OLD_CONFIG);
    });

    it('should save the hidden config', async () => {
      const listeners = {};
      const configClient = {
        addListener: (name, callback) => (listeners[name] = callback),
        get: jasmine.createSpy('get'),
        saveSync: jasmine.createSpy('saveSync')
      };
      spyOn(cv.io.rest.Client, 'getConfigClient').and.returnValue(configClient);
      const confirm = spyOn(qxl.dialog.Dialog, 'confirm');
      const { error, info } = cv.ui.manager.snackbar.Controller;
      const file = createFile('hidden.php');
      show(editor);
      editor.setFile(file);
      listeners.getSuccess({ getData: () => ({ influx: {} }) });

      expect(JSON.parse(editor.getCurrentContent())).toEqual({ influx: {} });
      expect(editors[0].getModel().language).toBe('json');
      file.set({ modified: true, valid: false });
      editor.save();

      expect(error).toHaveBeenCalledTimes(1);
      file.set({ valid: true, hasWarnings: true });
      editor.save();
      const [, answer, context] = confirm.calls.mostRecent().args;
      answer.call(context, false);

      expect(configClient.saveSync).not.toHaveBeenCalled();
      answer.call(context, true);

      expect(configClient.saveSync).toHaveBeenCalledTimes(1);
      file.setHasWarnings(false);
      editor.save();
      const [, data, callback, thisArg] = configClient.saveSync.calls.mostRecent().args;

      expect(data).toEqual({ influx: {} });
      callback.call(thisArg, { status: 500, statusText: 'error' });

      expect(error).toHaveBeenCalledTimes(2);
      expect(file.isModified()).toBeTrue();
      callback.call(thisArg, null);

      expect(info).toHaveBeenCalledTimes(1);
      expect(file.isModified()).toBeFalse();
      // not while another file is shown
      expect(await editor.saveFile(file)).toBeFalse();
    });

    it('should not show files that are not supported', () => {
      show(editor);
      editor.setFile(createFile('a.css', 'a {}'));
      const count = models.length;
      editor.setFile(createFile('a.zip', 'zip'));

      expect(models.length).toBe(count);
      expect(editor.getCurrentContent()).toBe('');
    });
  });

  describe('compare editor', () => {
    let editor;

    const answer = (name, ...args) => {
      const call = client.readSync.calls.all().find(({ args: [{ path }] }) => path.endsWith(name));
      call.args[1].apply(call.args[2], args);
    };

    beforeEach(() => (editor = show(new cv.ui.manager.editor.Diff())));

    const compare = (original, modified) => {
      const file = new cv.ui.manager.model.CompareFiles(createFile(original), createFile(modified));
      files.push(file);
      editor.setFile(file);
    };

    it('should compare two files', () => {
      compare('a.css', 'b.xml');

      expect(editors[0].options.readOnly).toBeTrue();
      answer('b.xml', null, '<new/>');

      expect(editors[0].getModel()).toBeNull();
      answer('a.css', null, 'old {}');
      const { original, modified } = editors[0].getModel();

      expect([original.language, modified.language]).toEqual(['css', 'xml']);
      expect([original.getValue(), modified.getValue()]).toEqual(['old {}', '<new/>']);
      expect(editor.getCurrentContent()).toBe('<new/>');
      expect(editor.save()).toBeUndefined();
    });

    it('should release the contents that are not shown anymore', () => {
      compare('a.css', 'b.css');
      answer('a.css', null, 'a');
      answer('b.css', null, 'b');
      compare('c.css', 'd.css');
      answer('c.css', null, 'c');
      answer('d.css', null, 'd');
      const { original, modified } = editors[0].getModel();

      expect([original.getValue(), modified.getValue()]).toEqual(['c', 'd']);
      expect(models.filter(model => !model.disposed)).toEqual([original, modified]);
      editor.clear();

      expect(models.every(model => model.disposed)).toBeTrue();
    });

    it('should tell when a file cannot be read', () => {
      compare('a.css', 'b.css');
      answer('a.css', 'error a');
      answer('b.css', 'error b');

      expect(cv.ui.manager.snackbar.Controller.error.calls.allArgs()).toEqual([['error a'], ['error b']]);
    });

    describe('upgrade', () => {
      let dialog;

      beforeEach(() => {
        dialog = { set: jasmine.createSpy('set') };
        spyOn(qxl.dialog.Dialog, 'confirm').and.returnValue(dialog);
        spyOn(qxl.dialog.Dialog, 'error');
        spyOn(editor, '_applyUpgrade');
        editor.setHandlerOptions({ upgradeVersion: true });
      });

      it('should show what has been changed', () => {
        const file = createFile('visu_config_a.xml');
        editor.setFile(file);
        answer('visu_config_a.xml', null, OLD_CONFIG);
        const { original, modified } = editors[0].getModel();

        expect(original.getValue()).toBe(OLD_CONFIG);
        expect(modified.getValue()).toContain(`lib_version="${cv.Version.LIBRARY_VERSION_PURE}"`);
        expect(file.isModified()).toBeTrue();
        expect(editors[0].options.readOnly).toBeFalse();
        const [message, callback, context] = qxl.dialog.Dialog.confirm.calls.mostRecent().args;

        expect(message).toContain('<li>');
        callback.call(context, false);

        expect(editor._applyUpgrade).not.toHaveBeenCalled();
        callback.call(context, true);

        expect(editor._applyUpgrade).toHaveBeenCalledTimes(1);
      });

      it('should not be possible for all files', () => {
        const closed = [];
        qx.event.message.Bus.subscribe('cv.manager.action.close', () => closed.push(true));
        const file = createFile('visu_config_a.xml');
        editor.setFile(file);
        answer('visu_config_a.xml', null, '<pages');

        expect(qxl.dialog.Dialog.error).toHaveBeenCalledTimes(1);
        expect(closed.length).toBe(1);
        answer('visu_config_a.xml', 'not found');

        expect(cv.ui.manager.snackbar.Controller.error).toHaveBeenCalledWith('not found');
        const closeFile = jasmine.createSpy('closeFile');
        spyOn(cv.ui.manager.Main, 'getInstance').and.returnValue({ closeFile });
        const readOnly = createFile('visu_config_b.xml');
        readOnly.setWriteable(false);
        editor.setFile(readOnly);

        expect(closeFile).toHaveBeenCalledOnceWith(readOnly);
        expect(client.readSync).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('field', () => {
    it('should edit the source code', () => {
      const field = new cv.ui.manager.form.SourceCodeField('', 'css');
      const values = [];
      field.setAutoSize(true);
      field.addListener('changeValue', ev => values.push(ev.getData()));

      expect(field.getValue()).toBe('');
      field.setValue('a {}');

      expect(field.getValue()).toBe('a {}');
      show(field);

      expect(field.getValue()).toBe('a {}');
      expect(editors[0].getModel().language).toBe('css');
      const { height } = field.getSizeHint();
      editors[0].setValue('a {\n  color: red;\n}\n');

      expect(values).toEqual(['a {\n  color: red;\n}\n']);
      expect(field.getValue()).toBe('a {\n  color: red;\n}\n');
      expect(field.getSizeHint().height).toBeGreaterThan(height);
      // does not move the cursor while the user is typing
      field.setValue('other');

      expect(field.getValue()).toBe('a {\n  color: red;\n}\n');
      field.resetValue();

      expect(field.getValue()).toBe('');
    });

    it('should not show the content of the last form', () => {
      show(new cv.ui.manager.form.SourceCodeField('a {}', 'css')).destroy();
      qx.ui.core.queue.Manager.flush();

      expect(editors[0].disposed).toBeTrue();
      const field = show(new cv.ui.manager.form.SourceCodeField('', 'css'));

      expect(field.getValue()).toBe('');
    });
  });

  it('should load the editor only once', async () => {
    const { Source } = cv.ui.manager.editor;
    const monaco = window.monaco;
    const environment = window.MonacoEnvironment;
    const nodes = [];
    window.monaco = undefined;
    spyOn(document.head, 'appendChild').and.callFake(node => nodes.push(node));
    spyOn(window, 'fetch').and.resolveTo({ text: async () => 'declare const qx: any;' });
    spyOn(window, 'Worker').and.callFake(function (url, options) {
      return options;
    });
    const blobs = spyOn(URL, 'createObjectURL').and.returnValue('blob:test');
    const context = {};
    const loaded = [];
    Source.load(function () {
      loaded.push(this);
    }, context);
    await new Promise(resolve => {
      Source.load(resolve);

      expect(nodes.map(node => node.tagName)).toEqual(['LINK', 'SCRIPT']);
      expect(nodes[1].textContent).toContain('/monaco/editor.main.js');
      window.monaco = monaco;
      document.dispatchEvent(new CustomEvent('cv-monaco-loaded'));
    });

    expect(loaded).toEqual([context]);
    expect(monaco.typescript.javascriptDefaults.addExtraLib).toHaveBeenCalledTimes(1);
    expect(monaco.languages.registerCompletionItemProvider.calls.allArgs().map(([language]) => language)).toEqual([
      'javascript',
      'xml'
    ]);
    const workers = [];
    for (const label of ['json', 'scss', 'handlebars', 'javascript', 'xml']) {
      window.MonacoEnvironment.getWorker('', label);
      workers.push(/([a-z]+)\.worker\.js/.exec(await blobs.calls.mostRecent().args[0].text())[1]);
    }

    expect(workers).toEqual(['json', 'css', 'html', 'ts', 'editor']);
    window.MonacoEnvironment = environment;
  });
});
