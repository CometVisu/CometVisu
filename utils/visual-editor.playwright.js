/**
 * Generate the figures of the visual editor in the English and German manuals.
 *
 * The editor saves the preview on the server and expects to find it there afterwards, so the files are kept here.
 */
const { expect, test } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const manual = path.join('doc', 'manual');

const getConfig = german => `<?xml version="1.0" encoding="UTF-8"?>
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="../visu_config_tile.xsd" version="1">
  <cv-meta>
    <cv-backend type="knxd"/>
    <cv-mapping name="${german ? 'Licht' : 'Light'}">
      <entry value="0">ri-lightbulb-line</entry>
      <entry value="1">ri-lightbulb-fill</entry>
    </cv-mapping>
    <cv-mapping name="${german ? 'Helligkeit' : 'Brightness'}">
      <entry value="0">${german ? 'Aus' : 'Off'}</entry>
      <entry range-min="1" range-max="50">${german ? 'Gedimmt' : 'Dimmed'}</entry>
      <entry value="*">${german ? 'Hell' : 'Bright'}</entry>
    </cv-mapping>
    <cv-styling name="${german ? 'Tür' : 'Door'}">
      <entry value="0">green</entry>
      <entry value="1">red</entry>
    </cv-styling>
  </cv-meta>
  <main>
    <cv-page id="living" name="${german ? 'Wohnzimmer' : 'Living room'}" icon="knxuf-scene_livingroom">
      <cv-group name="${german ? 'Licht' : 'Light'}" icon="ri-lightbulb-line" open="true">
        <cv-switch>
          <cv-address slot="address" transform="DPT:1.001">1/4/0</cv-address>
          <cv-icon slot="icon">ri-lightbulb-line</cv-icon>
          <span slot="primaryLabel">${german ? 'Decke' : 'Ceiling'}</span>
        </cv-switch>
        <cv-dimmer>
          <cv-address slot="switchAddress" transform="DPT:1.001">1/4/1</cv-address>
          <cv-address slot="brightnessAddress" transform="DPT:5.001">1/4/2</cv-address>
          <span slot="primaryLabel">${german ? 'Stehlampe' : 'Floor lamp'}</span>
        </cv-dimmer>
      </cv-group>
      <cv-group name="${german ? 'Klima' : 'Climate'}" icon="ri-temp-cold-line" open="true">
        <cv-rtc>
          <cv-address slot="hvacAddress" transform="DPT:20.102">4/1/0</cv-address>
          <cv-address slot="temperatureAddress" transform="DPT:9.001">4/1/1</cv-address>
          <span slot="label">${german ? 'Heizung' : 'Heating'}</span>
        </cv-rtc>
        <cv-shutter>
          <cv-address slot="downAddress" transform="DPT:1.008" mode="write" value="1">2/1/0</cv-address>
          <cv-address slot="stopAddress" transform="DPT:1.010" mode="write" value="1">2/1/1</cv-address>
          <cv-address slot="upAddress" transform="DPT:1.008" mode="write" value="0">2/1/0</cv-address>
          <cv-address slot="positionAddress" transform="DPT:5.001" mode="read">2/1/2</cv-address>
          <span slot="primaryLabel">${german ? 'Rollladen' : 'Shutter'}</span>
        </cv-shutter>
      </cv-group>
    </cv-page>
    <cv-page id="kitchen" name="${german ? 'Küche' : 'Kitchen'}" icon="ri-restaurant-line"/>
  </main>
</config>`;

/**
 * The selected widget can be operated after a short delay, that changes its frame
 * @param {import('@playwright/test').Page} page
 */
async function waitForOperation(page) {
  await page.waitForFunction(() => {
    const canvas = cv.ui.manager.control.ActionDispatcher.getInstance().getFocusedWidget().getChildControl('canvas');
    return !canvas._selected || canvas._operation;
  });
}

// what is shown in the figures
const scenes = {
  'visual-editor': async page => {
    await page.evaluate(() => {
      const editor = cv.ui.manager.control.ActionDispatcher.getInstance().getFocusedWidget();
      editor.setSelected(editor._getXmlElement(editor._getRootElement().getNode().querySelector('cv-switch')));
    });
  },
  'visual-editor-help': async page => {
    await page.evaluate(() => {
      const editor = cv.ui.manager.control.ActionDispatcher.getInstance().getFocusedWidget();
      editor.setSelected(editor._getXmlElement(editor._getRootElement().getNode().querySelector('cv-dimmer')));
      const { widget } = editor.getChildControl('properties').getInput('cv-address:brightnessAddress:0');
      const [label] = widget.getChildren();
      label.getChildren()[1].execute();
    });
  },
  'visual-editor-operate': async page => {
    await page.evaluate(() => {
      const editor = cv.ui.manager.control.ActionDispatcher.getInstance().getFocusedWidget();
      editor.setSelected(editor._getXmlElement(editor._getRootElement().getNode().querySelector('cv-switch')));
    });
    await waitForOperation(page);
    await page.evaluate(() => {
      const canvas = cv.ui.manager.control.ActionDispatcher.getInstance().getFocusedWidget().getChildControl('canvas');
      canvas.getDocument().querySelector('cv-switch cv-button').click();
    });
  },
  'visual-editor-templates': async page => {
    await page.evaluate(() => {
      cv.ui.manager.control.ActionDispatcher.getInstance().getFocusedWidget().create();
    });
    await expect(page.locator('[data-template="switch"]')).toBeVisible();
  },
  'visual-editor-source': async page => {
    await page.evaluate(() => {
      const editor = cv.ui.manager.control.ActionDispatcher.getInstance().getFocusedWidget();
      editor.setSelected(editor._getXmlElement(editor._getRootElement().getNode().querySelector('cv-shutter')));
      editor.getChildControl('properties').setMode('source');
    });
    await expect(page.locator('.monaco-editor .view-line').first()).toBeVisible();
  },
  'visual-editor-settings': async page => {
    await page.evaluate(() => {
      cv.ui.manager.control.ActionDispatcher.getInstance().getFocusedWidget().showSettings();
    });
  },
  'visual-editor-mapping': async page => {
    await page.evaluate(() => {
      const editor = cv.ui.manager.control.ActionDispatcher.getInstance().getFocusedWidget();
      editor._selectSetting(editor._getRootElement().getNode().querySelectorAll('cv-mapping')[1]);
    });
  },
  'visual-editor-mobile': async page => {
    await page.evaluate(() => {
      const editor = cv.ui.manager.control.ActionDispatcher.getInstance().getFocusedWidget();
      const buttons = editor.getChildControl('devices').getChildren();
      buttons.find(button => button.getModel() === 'mobile').execute();
    });
  }
};

/**
 * Handle all requests for the files of the manager
 * @param {import('@playwright/test').Page} page
 * @param {string} config
 */
async function mockFiles(page, config) {
  const files = { 'visu_config.xml': config };
  await page.route('**/rest/manager/index.php/fs?*', async route => {
    const request = route.request();
    const name = new URL(request.url()).searchParams.get('path');
    if (request.method() !== 'GET') {
      // new files are created in their folder
      const target = name === '.' ? 'visu_config_previewtemp_visual.xml' : name;
      files[target] = request.postData();
      await route.fulfill({ status: 200 });
    } else if (name === '.') {
      await route.fulfill({
        json: [
          {
            name: 'visu_config.xml',
            type: 'file',
            parentFolder: '',
            hasChildren: false,
            readable: true,
            writeable: true,
            trash: false,
            inTrash: false,
            mounted: false
          }
        ]
      });
    } else if (files[name]) {
      await route.fulfill({ contentType: 'text/xml;charset=UTF-8', body: files[name] });
    } else {
      // e.g. the folder for backups
      await route.fulfill({ json: [] });
    }
  });
  await page.route('**/resource/config/visu_config_previewtemp_visual.xml*', route =>
    route.fulfill({ contentType: 'text/xml;charset=UTF-8', body: files['visu_config_previewtemp_visual.xml'] })
  );
  await page.route('**/rest/manager/environment.php*', route =>
    route.fulfill({ contentType: 'application/json', path: 'source/test/fixtures/environment.php.json' })
  );
}

/**
 * Register the screenshots alongside the other documentation captures.
 * @param {object} config
 */
function registerVisualEditorScreenshots(config) {
  for (const language of ['en', 'de']) {
    if (config.language && config.language !== language) {
      continue;
    }
    const german = language === 'de';
    for (const [name, prepare] of Object.entries(scenes)) {
      const file = path.join(manual, language, 'config', '_static', `${name}.webp`);
      if (config.forced || !fs.existsSync(file)) {
        test(`Visual editor ${name} (${language})`, async ({ browser, baseURL }) => {
          const context = await browser.newContext({
            locale: german ? 'de-DE' : 'en-US',
            viewport: { width: 1300, height: 800 },
            serviceWorkers: 'block'
          });
          try {
            const page = await context.newPage();
            await page.addInitScript(() => localStorage.setItem('cv.custom_visu_config_xsd_missing', 'true'));
            await mockFiles(page, getConfig(german));
            await page.goto(new URL(`${config.target}/index.html?testMode=true&manager=1`, baseURL).href);
            await expect(page.locator('#manager')).toBeVisible({ timeout: 15000 });
            await page.evaluate(() =>
              qx.event.message.Bus.dispatchByName('cv.manager.openWith', {
                file: 'visu_config.xml',
                handler: 'cv.ui.manager.editor.Visual'
              })
            );
            await page.waitForFunction(
              () => {
                const editor = cv.ui.manager.control.ActionDispatcher.getInstance().getFocusedWidget();
                return editor instanceof cv.ui.manager.editor.Visual && !!editor.getChildControl('canvas')._layer;
              },
              null,
              { timeout: 30000 }
            );
            await prepare(page);
            await waitForOperation(page);
            // the icon fonts are loaded when they are needed
            await page.evaluate(async () => {
              await cv.ui.manager.editor.visual.IconChooser.getIcons();
              await document.fonts.ready;
            });
            await page.waitForTimeout(1000);
            await sharp(await page.screenshot()).webp().toFile(file);
          } finally {
            await context.close();
          }
        });
      }
    }
  }
}

module.exports = registerVisualEditorScreenshots;
