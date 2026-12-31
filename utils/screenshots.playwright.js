/**
 * Generate screenshots from widget examples using Playwright
 * Browser-driven screenshot generation used by the Playwright workflow
 *
 * @author Tobias Bräutigam
 * @since 2025
 */
const { test, chromium } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const CometVisuMockup = require('../source/test/playwright/pages/Mock');
const CometVisuEditorMockup = require('../source/test/playwright/pages/EditorMock');
const CometVisuDemo = require('../source/test/playwright/pages/Demo');
const { getExpandedViewportHeight } = require('./screenshotViewport');
const TYPE = 'webp'; // file type for screenshots

/**
 * Log to stdout (visible in Playwright output)
 * @param {...any} args
 */
function log(...args) {
  process.stdout.write(args.join(' ') + '\n');
}

/**
 * Log error to stderr (visible in Playwright output)
 * @param {...any} args
 */
function logError(...args) {
  process.stderr.write(args.join(' ') + '\n');
}

// Configuration from environment/command line
const config = {
  source: process.env.CV_SOURCE || null,
  subDir: process.env.CV_SUBDIR || null,
  screenshots: process.env.CV_SCREENSHOTS ? process.env.CV_SCREENSHOTS.split(',') : [],
  target: process.env.CV_TARGET || 'source',
  targetDir: process.env.CV_TARGET_DIR || null,
  forced: process.env.CV_FORCED === 'true',
  verbose: process.env.CV_VERBOSE === 'true',
  language: process.env.CV_LANGUAGE || null
};

const defaultWidth = 1300;
const defaultHeight = 800;

const stats = {
  total: 0,
  success: 0,
  error: 0,
  skipped: 0
};

const shotIndexFiles = [];
const shotIndex = {};
// Track screenshots created in this session to avoid duplicates
const createdScreenshots = new Set();

/**
 * Calculate a hash code for a string
 * @param s
 */
function hashCode(s) {
  return s.split('').reduce((a, b) => {
    a = ((a << 5) - a) + b.charCodeAt(0);
    return a & a;
  }, 0);
}

/**
 * Expand the optional `extraViewports` list into additional screenshot
 * entries (named with a suffix) so the same design definition can be
 * delivered for mobile, tablet and wall-panel formats without duplicating
 * every data array.
 * @param settings
 */
function applyViewportVariants(settings) {
  const extra = settings.extraViewports;
  if (!Array.isArray(extra) || !extra.length || !Array.isArray(settings.screenshots)) {
    return;
  }
  const base = settings.screenshots.slice();
  for (const setting of base) {
    for (const viewport of extra) {
      settings.screenshots.push({
        ...setting,
        name: setting.name + (viewport.suffix || ''),
        screenWidth: viewport.width,
        screenHeight: viewport.height,
        gotoPage: viewport.gotoPage ?? setting.gotoPage,
        fullViewport: setting.fullViewport ?? viewport.fullViewport ?? settings.fullViewport,
        fullElement: setting.fullElement ?? viewport.fullElement ?? settings.fullElement,
        expandPage: setting.expandPage ?? viewport.expandPage ?? settings.expandPage
      });
    }
  }
}

/**
 * Create directory recursively if it doesn't exist
 * @param dir
 */
function createDir(dir) {
  if (dir.endsWith('/')) {
    dir = dir.slice(0, -1);
  }
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o755 });
  }
}

/**
 * Crop and optionally resize an image
 * @param imageBuffer
 * @param targetFile
 * @param size
 * @param location
 * @param targetWidth
 * @param targetHeight
 * @param backgroundColor
 */
async function cropImage(imageBuffer, targetFile, size, location, targetWidth, targetHeight, backgroundColor) {
  let image = sharp(imageBuffer);
  if (backgroundColor) {
    image = image.flatten({background: backgroundColor});
  }
  const metadata = await image.metadata();

  // Get device pixel ratio (assume 1 for headless)
  const dpr = 1;

  // Calculate crop region
  const cropX = Math.max(0, Math.round(location.x * dpr));
  const cropY = Math.max(0, Math.round(location.y * dpr));
  const cropWidth = Math.min(Math.round(size.width * dpr), metadata.width - cropX);
  const cropHeight = Math.min(Math.round(size.height * dpr), metadata.height - cropY);

  let pipeline = image.extract({
    left: cropX,
    top: cropY,
    width: cropWidth,
    height: cropHeight
  });

  // Resize if target dimensions are specified
  if (targetWidth && targetHeight) {
    pipeline = pipeline.resize(targetWidth, targetHeight);
  }

  await pipeline.toFormat(TYPE).toFile(targetFile);
}

/**
 * Prepare screenshot directory and index
 * @param screenshotDir
 */
function prepareScreenshotDir(screenshotDir) {
  createDir(screenshotDir);
  const indexFile = path.join(screenshotDir, 'shot-index.json');
  
  if (fs.existsSync(indexFile)) {
    try {
      const indexData = fs.readFileSync(indexFile, 'utf-8');
      shotIndex[screenshotDir] = JSON.parse(indexData);
    } catch (e) {
      logError('Error parsing screenshot index:', indexFile, e.message);
      shotIndex[screenshotDir] = {};
    }
  } else {
    shotIndex[screenshotDir] = {};
  }
  
  // Always register the index file for saving
  if (!shotIndexFiles.includes(indexFile)) {
    shotIndexFiles.push(indexFile);
  }
  
  return indexFile;
}

/**
 * Save shot index files
 */
function saveShotIndex() {
  if (config.verbose) {
    log(`Saving ${shotIndexFiles.length} shot index file(s)...`);
  }
  for (const indexFile of shotIndexFiles) {
    try {
      const dir = path.dirname(indexFile);
      if (shotIndex[dir]) {
        // Clean up entries for non-existent files
        const existingFiles = fs.readdirSync(dir)
          .filter(file => file.endsWith(`.${TYPE}`))
          .map(file => file.replace(`.${TYPE}`, ''));
        
        for (const file in shotIndex[dir]) {
          if (!existingFiles.includes(file)) {
            delete shotIndex[dir][file];
          }
        }
        
        fs.writeFileSync(indexFile, JSON.stringify(shotIndex[dir], null, 4));
        if (config.verbose) {
          log(`Saved shot index: ${indexFile}`);
        }
      }
    } catch (e) {
      logError('Error saving shot index:', indexFile, e.message);
    }
  }
}

// Determine examples directory
const examplesDir = config.source || path.join('cache', 'widget_examples');
const subDirsMode = !config.source;

// Full-screen animation scenes are captured in their own browser contexts.
if (config.source && path.resolve(config.source) === path.resolve('doc/manual/_screenshots') &&
  (!config.screenshots.length || config.screenshots.includes('screensavers'))) {
  require('./screensavers.playwright')(config);
}
if (config.source && path.resolve(config.source) === path.resolve('doc/manual/_screenshots') &&
  (!config.screenshots.length || config.screenshots.includes('visual-editor'))) {
  require('./visual-editor.playwright')(config);
}

/**
 * Check if a screenshot file needs any screenshots to be generated.
 * This is used for pre-filtering before test registration to avoid
 * starting tests that will be entirely skipped.
 * @param filePath
 */
function needsScreenshots(filePath) {
  if (!fs.existsSync(filePath)) {
    return false;
  }
  
  try {
    const rawData = fs.readFileSync(filePath, 'utf-8');
    const settings = JSON.parse(rawData);
    applyViewportVariants(settings);
    
    // Determine language
    if (!settings.language) {
      const fileName = path.basename(filePath);
      const langMatch = fileName.match(/^([a-z]{2})_/);
      settings.language = langMatch ? langMatch[1] : 'de';
    }
    
    // Calculate settings hash for screenshots without individual hash
    const settingsHash = hashCode(JSON.stringify(settings));
    
    for (const setting of settings.screenshots) {
      const hash = setting.hash || settingsHash;
      
      if (setting.locales) {
        for (const locale of setting.locales) {
          const screenshotDir = path.join(
            ...[settings.baseDir, locale, settings.screenshotDir].filter(Boolean)
          );
          if (needsScreenshot(setting.name, hash, screenshotDir)) {
            return true;
          }
        }
      } else if (needsScreenshot(setting.name, hash, settings.screenshotDir)) {
        return true;
      }
    }
    
    // All screenshots exist and are up-to-date
    return false;
  } catch (e) {
    // On error, assume we need to process this file
    return true;
  }
}

/**
 * Check if a single screenshot needs to be created.
 * A screenshot needs to be created if:
 * - The file doesn't exist, OR
 * - Forced regeneration is enabled
 * 
 * Note: Hash mismatches are ignored for pre-filtering because multiple
 * source files may produce the same screenshot with different hashes.
 * The screenshot only needs to exist.
 * @param name
 * @param hash
 * @param screenshotDir
 */
function needsScreenshot(name, hash, screenshotDir) {
  const imgPath = path.join(screenshotDir, `${name}.${TYPE}`);
  
  // File doesn't exist
  if (!fs.existsSync(imgPath)) {
    return true;
  }
  
  // Forced regeneration
  if (config.forced) {
    return true;
  }
  
  // Screenshot exists - no need to recreate
  // (Hash mismatches between multiple source files are handled at runtime)
  return false;
}

/**
 * Check for duplicate screenshot definitions across all files.
 * Returns an object mapping "screenshotDir/name" to array of source files.
 * @param allFiles
 */
function findDuplicates(allFiles) {
  const screenshotSources = {}; // Map: "dir/name" -> [sourceFile1, sourceFile2, ...]
  
  for (const filePath of allFiles) {
    if (!fs.existsSync(filePath)) {
      continue;
    }
    
    try {
      const rawData = fs.readFileSync(filePath, 'utf-8');
      const settings = JSON.parse(rawData);
      applyViewportVariants(settings);
      
      for (const setting of settings.screenshots) {
        if (setting.locales) {
          for (const locale of setting.locales) {
            const screenshotDir = path.join(
              ...[settings.baseDir, locale, settings.screenshotDir].filter(Boolean)
            );
            const key = `${screenshotDir}/${setting.name}`;
            if (!screenshotSources[key]) {
              screenshotSources[key] = [];
            }
            screenshotSources[key].push(filePath);
          }
        } else {
          const key = `${settings.screenshotDir}/${setting.name}`;
          if (!screenshotSources[key]) {
            screenshotSources[key] = [];
          }
          screenshotSources[key].push(filePath);
        }
      }
    } catch (e) {
      // Skip files with parse errors
    }
  }
  
  // Find duplicates (more than one source file for the same screenshot)
  const duplicates = {};
  for (const [key, sources] of Object.entries(screenshotSources)) {
    if (sources.length > 1) {
      duplicates[key] = sources;
    }
  }
  
  return duplicates;
}

// Collect all screenshot definition files
/**
 *
 */
function collectFiles() {
  const files = [];
  
  if (!fs.existsSync(examplesDir)) {
    logError('Examples directory not found:', examplesDir);
    return files;
  }
  
  fs.readdirSync(examplesDir).forEach(fileName => {
    const subDir = path.join(examplesDir, fileName);
    
    if (subDirsMode) {
      if (config.subDir && config.subDir !== fileName) {
        return;
      }
      
      if (fs.statSync(subDir).isDirectory()) {
        fs.readdirSync(subDir).forEach(subFileName => {
          if (config.screenshots.length > 0 && !config.screenshots.includes(subFileName)) {
            return;
          }
          if (!subFileName.endsWith('.json')) {
            return;
          }
          if (config.language && !subFileName.startsWith(config.language + '_')) {
            return;
          }
          const fullPath = path.join(subDir, subFileName);
          if (needsScreenshots(fullPath)) {
            files.push(fullPath);
          } else {
            skippedFiles.push(fullPath);
          }
        });
      }
    } else {
      if (config.screenshots.length > 0 && !config.screenshots.includes(fileName)) {
        return;
      }
      if (!fileName.endsWith('.json')) {
        return;
      }
      if (needsScreenshots(subDir)) {
        files.push(subDir);
      } else {
        skippedFiles.push(subDir);
      }
    }
  });
  
  return files;
}

const skippedFiles = [];
const files = collectFiles();

// Check for duplicate screenshot definitions
const allFilesToCheck = [...files, ...skippedFiles];
const duplicates = findDuplicates(allFilesToCheck);

if (Object.keys(duplicates).length > 0) {
  logError('\n\x1b[31m========== DUPLICATE SCREENSHOT DEFINITIONS FOUND ==========\x1b[0m');
  for (const [screenshot, sources] of Object.entries(duplicates)) {
    logError(`\n\x1b[31mDuplicate:\x1b[0m ${screenshot}`);
    logError('  Defined in:');
    for (const source of sources) {
      logError(`    - ${source}`);
    }
  }
  logError('\n\x1b[31mPlease fix the duplicate definitions before continuing.\x1b[0m\n');
  process.exit(1);
}

// Log pre-filtered files count
if (config.verbose && skippedFiles.length > 0) {
  log(`Pre-filtered ${skippedFiles.length} file(s) with up-to-date screenshots`);
}

// Generate tests for each screenshot file
test.describe('Screenshot Generation', () => {
  test.afterAll(() => {
    // Print summary
    const color = stats.error > 0 ? '\x1b[31m' : '\x1b[32m';
    const filesInfo = skippedFiles.length > 0 ? ` (${skippedFiles.length} files pre-filtered)` : '';
    const result = `${stats.success}/${stats.total} screenshots created. ${stats.skipped} skipped. ${stats.error} failed${filesInfo}`;
    const separator = '#'.repeat(result.length + 8);
    
    log(color);
    log('\n' + separator);
    log('#  ', result, '  #');
    log(separator);
    log('\x1b[0m');
    
    // Save shot index files
    saveShotIndex();
  });

  // Add a placeholder test when all files are pre-filtered to avoid "no tests found" error
  if (files.length === 0) {
    test('All screenshots up-to-date', () => {
      // Nothing to do - all screenshots were pre-filtered as up-to-date
    });
  }

  for (const filePath of files) {
    test(`Generate screenshots from ${path.basename(filePath)}`, async ({ browser }) => {
      if (!fs.existsSync(filePath)) {
        return;
      }

      const rawData = fs.readFileSync(filePath, 'utf-8');
      let settings;
      
      try {
        settings = JSON.parse(rawData);
        applyViewportVariants(settings);
      } catch (e) {
        logError('Error parsing settings:', filePath, e.message);
        stats.error++;
        stats.total++;
        return;
      }

      // Determine language: from settings.language, from filename prefix, or default 'de'
      if (!settings.language) {
        const fileName = path.basename(filePath);
        const langMatch = fileName.match(/^([a-z]{2})_/);
        if (langMatch) {
          settings.language = langMatch[1];
        } else {
          settings.language = 'de';
        }
      }

      // Create a new browser context with the correct locale
      const context = await browser.newContext({
        locale: settings.language,
        viewport: { width: defaultWidth, height: defaultHeight }
      });
      const page = await context.newPage();

      // Prepare screenshot directories
      const runIndexFiles = [];
      let settingsHash;
      
      if (!settings.baseDir) {
        runIndexFiles.push([
          prepareScreenshotDir(settings.screenshotDir),
          settings.screenshotDir
        ]);
      } else {
        for (const setting of settings.screenshots) {
          if (setting.locales) {
            for (const locale of setting.locales) {
              const dir = path.join(
                ...[settings.baseDir, locale, settings.screenshotDir].filter(Boolean)
              );
              runIndexFiles.push([prepareScreenshotDir(dir), dir]);
            }
          } else {
            // Also prepare for settings without locales
            const dir = path.join(
              ...[settings.baseDir, settings.language, settings.screenshotDir].filter(Boolean)
            );
            if (!runIndexFiles.some(([_, d]) => d === dir)) {
              runIndexFiles.push([prepareScreenshotDir(dir), dir]);
            }
          }
        }
      }
      
      // Also ensure the default screenshotDir is prepared (only relevant when
      // no baseDir is used; with a baseDir the per-locale directories above are
      // the canonical ones and preparing the bare screenshotDir would create a
      // stray folder in the repository root).
      if (!settings.baseDir && !runIndexFiles.some(([_, d]) => d === settings.screenshotDir)) {
        prepareScreenshotDir(settings.screenshotDir);
      }

      // Check which screenshots need to be created
      const skippedScreenshots = [];
      const screenshots = [];
      let allSkipped = true;

      const checkExists = (setting, screenshotDir) => {
        const imgPath = path.join(screenshotDir, `${setting.name}.${TYPE}`);
        const cacheKey = `${screenshotDir}/${setting.name}`;
        
        // Check if already created in this session
        if (createdScreenshots.has(cacheKey)) {
          if (config.verbose) {
            log('Already created in this session, skipping:', imgPath);
          }
          stats.skipped++;
          stats.total++;
          skippedScreenshots.push(screenshotDir + setting.name);
          return;
        }
        
        if (!fs.existsSync(imgPath)) {
          if (config.verbose) {
            log('File not found, creating screenshot:', imgPath);
          }
          screenshots.push(setting.name);
          allSkipped = false;
        } else if (setting.hash) {
          if (shotIndex[screenshotDir]?.[setting.name] === setting.hash && !config.forced) {
            stats.skipped++;
            stats.total++;
            skippedScreenshots.push(screenshotDir + setting.name);
          } else {
            if (config.verbose) {
              log('Hash mismatch, creating screenshot:', imgPath);
            }
            screenshots.push(setting.name);
            allSkipped = false;
          }
        } else {
          stats.skipped++;
          stats.total++;
          skippedScreenshots.push(screenshotDir + setting.name);
        }
      };

      for (const setting of settings.screenshots) {
        if (!setting.hash) {
          if (!settingsHash) {
            settingsHash = hashCode(JSON.stringify(settings));
          }
          setting.hash = settingsHash;
        }
        
        if (setting.locales) {
          for (const locale of setting.locales) {
            checkExists(
              setting,
              path.join(...[settings.baseDir, locale, settings.screenshotDir].filter(Boolean))
            );
          }
        } else {
          checkExists(setting, settings.screenshotDir);
        }
      }

      if (allSkipped) {
        return;
      }

      // Determine mockup type and create page object
      let mockup;
      let selectorPrefix = settings.structure === 'tile' ? '' : '.activePage ';
      const loadManager = settings.mode === 'editor' || settings.mode === 'manager' || settings.editor;

      if (settings.mode === 'real') {
        mockup = new CometVisuDemo(page, settings.config, {
          target: settings.target || config.target,
          structure: settings.structure,
          pageLoaded: settings.pageLoaded,
          extraParams: settings.urlParams
        });
      } else if (loadManager) {
        mockup = new CometVisuEditorMockup(page, config.target);
        selectorPrefix = '';
      } else {
        mockup = new CometVisuMockup(page, config.target, settings.structure === 'tile');
      }

      if (settings.selector.includes('.activePage') || settings.selector.includes('#')) {
        selectorPrefix = '';
      }

      const uiWaitTimeout = loadManager ? mockup.timeout.xl : mockup.timeout.l;

      // Mock the configuration
      if (settings.mode !== 'real' && settings.mode !== 'manager') {
        await mockup.mockupConfig(settings.config);
      }

      // Mock fixtures
      if (settings.fixtures) {
        for (const fixture of settings.fixtures) {
          await mockup.mockupFixture(fixture);
          if (config.verbose) {
            log('Mocked fixture:', fixture.targetPath);
          }
        }
      }

      // Dismiss "demo environment" popups that would otherwise end up in the
      // screenshots (e.g. the missing custom_visu_config.xsd notification that
      // the real backend reports for demo configs).
      await page.addInitScript(() => {
        try {
          localStorage.setItem('cv.custom_visu_config_xsd_missing', 'true');
        } catch (e) {
          // ignore
        }
      });

      // Navigate to the page
      await mockup.to();

      // Initialize backend connections
      await page.evaluate(() => {
        if (typeof window._receive !== 'function') {
          cv.io.BackendConnections.initBackendClients();
        }
      });

      // Handle editor/manager specific setup
      if (loadManager) {
        await page.waitForSelector('#manager', { state: 'visible', timeout: uiWaitTimeout });

        if (settings.mode === 'editor' || settings.editor) {
          const editorMockup = mockup;
          await editorMockup.editConfig(
            settings.configFileName ?? 'mockup',
            settings.showPreview
          );

          await page.waitForSelector(
            'div[qxclass="qx.ui.tree.VirtualTree"] div[qxclass="cv.ui.manager.tree.VirtualElementItem"]',
            { state: 'visible', timeout: uiWaitTimeout }
          );

          if (settings.complex) {
            await editorMockup.enableExpertMode();
          }

          await editorMockup.openWidgetElement(
            settings.widget,
            settings.editor === 'attributes'
          );
        }

        if (settings.openFile) {
          if (settings.openFile.config) {
            await mockup.dispatchAction('openWith', {
              file: settings.openFile.name,
              ...settings.openFile.config
            });
          } else {
            await mockup.dispatchAction('open', settings.openFile.name);
          }
          await page.waitForSelector(settings.openFile.waitFor, {
            state: 'visible',
            timeout: uiWaitTimeout
          });
        }
      }

      // Wait for rendering
      const initialSleep = Number.parseInt(settings.sleep, 10);
      await page.waitForTimeout(Number.isNaN(initialSleep) ? 1000 : initialSleep);

      // Wait until the base widget exists. Some examples only become visible
      // after data updates or screenshot-specific interactions.
      const contextMenuTarget = settings.special?.contextMenu
        ? `div[data-nodename="${settings.widget}"]`
        : settings.rightClickOn;
      const widget = page.locator(selectorPrefix + settings.selector);
      if (!contextMenuTarget) {
        await widget.first().waitFor({ state: 'attached', timeout: uiWaitTimeout });
      }

      // Send the configured data updates to the (already subscribed) widgets.
      const applyData = async setting => {
        if (!(setting.data && Array.isArray(setting.data))) {
          return;
        }
        for (const data of setting.data) {
          let value = data.value;

          if (data.type === 'json') {
            try {
              value = JSON.parse(value);
            } catch (e) {
              logError('Error parsing JSON data:', e.message);
            }
          } else if (data.type === 'time') {
            const date = new Date();
            const parts = value.split(':').map(v => parseInt(v, 10));
            date.setHours(...parts);
            value = await mockup.encode({ transform: data.transform }, date);
          } else if (data.type === 'date') {
            value = await mockup.encode({ transform: data.transform }, new Date(value));
          } else if (data.transform && data.transform !== 'raw') {
            value = await mockup.encode({ transform: data.transform }, value);
          }

          await mockup.sendUpdate(data.address, value);
        }
        await page.waitForTimeout(100);
      };

      // Process each screenshot
      let previousIsMobile = null;
      for (const setting of settings.screenshots) {
        if (skippedScreenshots.includes(setting.name)) {
          continue;
        }

        try {
          // Set viewport size
          await page.setViewportSize({
            width: setting.screenWidth > 0 ? setting.screenWidth : defaultWidth,
            height: setting.screenHeight > 0 ? setting.screenHeight : defaultHeight
          });

          // The application decides "mobile" once at startup and does not
          // re-evaluate it on window resizes, so a variant rendered after a
          // viewport change would keep the desktop widget sizing. Reload when
          // the breakpoint changes so widgets re-read their mobile sizes.
          const isMobile =
            (setting.screenWidth > 0 ? setting.screenWidth : defaultWidth) < 600;
          if (previousIsMobile !== null && previousIsMobile !== isMobile) {
            await page.reload();
            await page.waitForTimeout(2500);
          }
          previousIsMobile = isMobile;
          await page.evaluate(() => {
            const app = window.cv?.Application?.getInstance?.();
            const config = window.cv?.Config;
            if (app && config && typeof app.setMobile === 'function') {
              app.setMobile(window.innerWidth < config.maxMobileScreenWidth);
            }
            window.dispatchEvent(new Event('resize'));
          });
          const hasFlow = settings.structure === 'tile' && await page.locator('cv-flow').count() > 0;
          // Flow animates its viewBox for 500ms after a resize.
          await page.waitForTimeout(hasFlow ? 650 : 120);

          // Undo the page expansion from the previous variant before navigating.
          await page.evaluate(() => {
            document.querySelectorAll('[data-cv-screenshot-expanded]').forEach(el => {
              el.style.height = '';
              el.style.maxHeight = '';
              el.style.overflow = '';
              el.style.display = '';
              delete el.dataset.cvScreenshotExpanded;
            });
            document.documentElement.style.height = '';
            document.body.style.height = '';
          });

          if (setting.theme) {
            await page.evaluate(theme => {
              localStorage.setItem('system:theme', theme);
              document.documentElement.setAttribute('data-theme', theme);
              // Notify widgets that display the theme (e.g. <themetoggle>) so
              // the screenshot never shows a stale label for the forced theme.
              try {
                window.cv?.data?.Model?.getInstance?.().onUpdate('theme', theme, 'system');
              } catch (e) {
                // model may not be available in every structure
              }
            }, setting.theme);
            await page.waitForTimeout(250);
          }

          // Viewport changes do not always emit a resize event when two
          // consecutive shots use the same size. Re-apply the pure layout
          // explicitly so every variant is rendered at its own breakpoint
          // before values are applied (slider handles use the track width).
          if (settings.structure === 'pure') {
            await page.evaluate(() => {
              const Manager = window.cv?.ui?.structure?.pure?.layout?.Manager;
              const controller = window.cv?.Application?.structureController;
              if (Manager && controller) {
                Manager.adjustColumns();
                const currentPage = controller.getCurrentPage?.();
                if (currentPage) {
                  Manager.applyColumnWidths('#' + currentPage.getPath(), true);
                }
              }
            });
            await page.waitForTimeout(80);
          }

          // Send data updates BEFORE navigating: the widgets are already
          // subscribed, and while their page is still hidden the values are
          // applied instantly (no animation), so e.g. sliders are at the right
          // position when the page is shown.
          await applyData(setting);

          // Handle click actions
          if (setting.clickPath) {
            const actor = page.locator(setting.clickPath).first();
            await actor.click();
            const waitFor = setting.waitFor || selectorPrefix + settings.selector;
            await page.waitForSelector(waitFor, { state: 'visible', timeout: uiWaitTimeout });
          }

          // Handle page navigation. Give slider animations time to settle:
          // when the target page is already active the data updates animate
          // instead of being applied instantly.
          if (setting.gotoPage) {
            await mockup.goToPage(setting.gotoPage, true);
            await page.waitForTimeout(500);
          }

          // Handle hover
          if (setting.hoverOn) {
            const ele = page.locator(setting.hoverOn).first();
            await ele.hover();
          }

          // Wait for specific element
          if (setting.waitFor) {
            await page.waitForSelector(setting.waitFor, { state: 'visible', timeout: uiWaitTimeout });
          }

          if (contextMenuTarget) {
            // Resizing dismisses Qooxdoo menus, so open them at the capture viewport.
            await page.locator(contextMenuTarget).first().click({ button: 'right' });
            await page.mouse.move(400, 0);
          }

          const shotLocator = setting.selector ? page.locator(selectorPrefix + setting.selector) : widget;
          const shotWidget = (contextMenuTarget ? shotLocator.filter({ visible: true }) : shotLocator).first();
          await shotWidget.waitFor({ state: 'visible', timeout: uiWaitTimeout });

          // Re-apply the pure layout after the final navigation, then refresh
          // the values once more so slider handles use the final track width
          // (theme/page transitions can otherwise re-create the layout).
          if (settings.structure === 'pure') {
            await page.evaluate(() => {
              const Manager = window.cv?.ui?.structure?.pure?.layout?.Manager;
              const controller = window.cv?.Application?.structureController;
              if (Manager && controller) {
                Manager.adjustColumns();
                const currentPage = controller.getCurrentPage?.();
                if (currentPage) {
                  Manager.applyColumnWidths('#' + currentPage.getPath(), true);
                }
                // Slider widgets cache the track width and only recalculate
                // when the resize handler invalidates the screen size.
                window.cv?.ui?.structure?.pure?.layout?.ResizeHandler?.invalidateScreensize?.();
              }
            });
            await page.waitForTimeout(120);
            await applyData(setting);
            await page.waitForTimeout(350);
          }

          // The pure structure scrolls inside `.activePage`. For full-page
          // design shots let the page grow to its content height first.
          if ((setting.expandPage || settings.expandPage) && !(setting.fullViewport || settings.fullViewport)) {
            await page.evaluate(() => {
              const pageEl = document.querySelector('.activePage');
              if (pageEl) {
                pageEl.dataset.cvScreenshotExpanded = 'true';
                pageEl.style.height = 'auto';
                pageEl.style.maxHeight = 'none';
                pageEl.style.overflow = 'visible';
                pageEl.style.display = 'flow-root';
                // Floated widget containers can overflow the page box. Size
                // the page explicitly to the lowest group so the element
                // screenshot contains every row.
                const rect = pageEl.getBoundingClientRect();
                let bottom = rect.bottom;
                pageEl.querySelectorAll('.group').forEach(group => {
                  bottom = Math.max(bottom, group.getBoundingClientRect().bottom);
                });
                pageEl.style.height = `${Math.ceil(bottom - rect.top + 64)}px`;
              }
              document.documentElement.style.height = 'auto';
              document.body.style.height = 'auto';
            });
            await page.waitForTimeout(250);
          }

          // Get element dimensions
          let size = setting.size || await shotWidget.boundingBox();
          let location = setting.location || await shotWidget.boundingBox();

          if (!size || !location) {
            throw new Error('Could not get element dimensions');
          }

          // Apply location offset
          if (setting.locationOffset) {
            location.x += setting.locationOffset.x;
            location.y += setting.locationOffset.y;
          }

          // Apply margin
          if (setting.margin) {
            const margins = Array.isArray(setting.margin)
              ? setting.margin
              : [setting.margin, setting.margin, setting.margin, setting.margin];
            
            location.y -= margins[0];
            location.x -= margins[3];
            size.width += margins[1] + margins[3];
            size.height += margins[0] + margins[2];
          }

          location.x = Math.max(0, location.x);
          location.y = Math.max(0, location.y);

          // Additional sleep
          if (setting.sleep) {
            await page.waitForTimeout(parseInt(setting.sleep));
          }

          // Process locales
          const locales = setting.locales || [settings.language || 'de'];

          for (const locale of locales) {
            const screenshotDir = settings.baseDir
              ? path.join(...[settings.baseDir, locale, settings.screenshotDir].filter(Boolean))
              : settings.screenshotDir;

            if (skippedScreenshots.includes(screenshotDir + setting.name)) {
              continue;
            }

            // Set the locale. The page is loaded with the browser context
            // locale set from `settings.language` (derived from the file name),
            // so the structure translates correctly on the initial render.
            if (locale) {
              const result = await mockup.setLocale(locale);
              if (config.verbose) {
                log(result);
              }
            }

            // Take screenshot
            const imgFile = path.join(screenshotDir, `${setting.name}.${TYPE}`);

            if (config.verbose) {
              log(`Creating screenshot: ${setting.name} (${locale})`);
            }

            const opaque = settings.opaque === true;
            let background;
            if (settings.keepBackground !== true) {
              background = opaque ? setting.background || settings.background || '#ffffff' : 'transparent';
              await page.evaluate(
                ({ isOpaque, background }) => {
                  const styleId = '__cv_screenshot_transparent_background';
                  document.getElementById(styleId)?.remove();
                  const style = document.createElement('style');
                  style.id = styleId;
                  style.textContent = isOpaque
                    ? `html, body { background: ${background} !important; }`
                    : 'html, body { background: transparent !important; }';
                  document.head.appendChild(style);
                },
                { isOpaque: opaque, background }
              );
            }

            let scaledWidth;
            let scaledHeight;
            if (settings.scale) {
              const scale = parseInt(settings.scale) / 100;
              scaledWidth = Math.round(size.width * scale);
              scaledHeight = Math.round(size.height * scale);
            }

            if (setting.fullViewport || settings.fullViewport) {
              // Device-format shot (e.g. 1920x1080 wall panel). Capture the
              // complete viewport so the delivered image matches the device.
              const viewportBuffer = await page.screenshot({ fullPage: false, omitBackground: !opaque });
              let image = sharp(viewportBuffer);
              if (opaque && background) {
                image = image.flatten({ background });
              }
              await image.toFormat(TYPE).toFile(imgFile);
            } else if (setting.fullElement || settings.fullElement) {
              // Capture the whole element. Grow the viewport first so content
              // below the fold is actually painted (content-visibility can
              // otherwise leave blank areas in stitched element screenshots).
              // The element's top offset must be part of the height so the
              // element fits into the viewport (and fixed footers stay at the
              // bottom of the captured element).
              let elementBox = await shotWidget.boundingBox();
              const viewportSize = page.viewportSize();
              if (elementBox && viewportSize) {
                const expandedHeight = getExpandedViewportHeight(elementBox, viewportSize.height);
                if (expandedHeight !== viewportSize.height) {
                  await page.setViewportSize({
                    width: viewportSize.width,
                    height: expandedHeight
                  });
                  await page.waitForTimeout(400);
                  elementBox = await shotWidget.boundingBox();
                }
              }
              const elementBuffer = await shotWidget.screenshot({ omitBackground: !opaque });
              let image = sharp(elementBuffer);
              if (opaque && background) {
                image = image.flatten({ background });
              }
              if (scaledWidth && scaledHeight) {
                image = image.resize(scaledWidth, scaledHeight);
              }
              await image.toFormat(TYPE).toFile(imgFile);
            } else {
              // Playwright returns PNG data; Sharp encodes the cropped image as WebP.
              const imageBuffer = await page.screenshot({
                fullPage: false,
                omitBackground: !opaque
              });
              await cropImage(imageBuffer, imgFile, size, location, scaledWidth, scaledHeight, opaque ? background : null);
            }

            // Update shot index
            if (setting.hash) {
              if (!shotIndex[screenshotDir]) {
                shotIndex[screenshotDir] = {};
              }
              shotIndex[screenshotDir][setting.name] = setting.hash;
              
              // Save index for this directory
              const indexFile = path.join(screenshotDir, 'shot-index.json');
              fs.writeFileSync(indexFile, JSON.stringify(shotIndex[screenshotDir], null, 4));
            }
            
            // Mark as created in this session to prevent duplicates
            createdScreenshots.add(`${screenshotDir}/${setting.name}`);

            stats.success++;
            stats.total++;
          }
        } catch (error) {
          logError(`Error creating screenshot ${setting.name}:`, error.message);
          stats.error++;
          stats.total++;
        }
      }

      // Reset fixtures
      if (settings.fixtures) {
        for (const fixture of settings.fixtures) {
          await mockup.resetMockupFixture(fixture);
        }
      }

      // Close the browser context
      await context.close();
    });
  }
});
