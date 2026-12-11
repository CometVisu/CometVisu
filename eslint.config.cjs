'use strict';

const { FlatCompat } = require('@eslint/eslintrc');
const globals = require('globals');
const qxBrowserConfig = require('@qooxdoo/eslint-config-qx/browser');
const jasmine = require('eslint-plugin-jasmine');
const customElements = require('eslint-plugin-custom-elements');

const compat = new FlatCompat({
  baseDirectory: __dirname,
  resolvePluginsRelativeTo: __dirname
});

/**
 *
 * @param text
 * @param searchValue
 */
function countOccurrences(text, searchValue) {
  return text.split(searchValue).length - 1;
}

/**
 *
 * @param text
 */
function rewriteQooxdooConstructSuperCalls(text) {
  const lines = text.split('\n');
  let inConstruct = false;
  let constructBraceDepth = 0;

  return lines.map(line => {
    if (!inConstruct) {
      if (/^\s*construct\s*\(/.test(line)) {
        inConstruct = true;
        constructBraceDepth = countOccurrences(line, '{') - countOccurrences(line, '}');
      }
      return line;
    }

    const rewrittenLine = constructBraceDepth === 1 ? line.replace(/\bsuper\s*\(/g, 'super.constructor(') : line;
    constructBraceDepth += countOccurrences(line, '{') - countOccurrences(line, '}');

    if (constructBraceDepth <= 0) {
      inConstruct = false;
      constructBraceDepth = 0;
    }

    return rewrittenLine;
  }).join('\n');
}

const qooxdooCompatPlugin = {
  processors: {
    construct: {
      preprocess(text) {
        if (!text.includes('qx.Class.define') || !text.includes('construct(')) {
          return [text];
        }

        return [rewriteQooxdooConstructSuperCalls(text)];
      },
      postprocess(messages) {
        return messages.flat();
      },
      supportsAutofix: true
    }
  }
};

module.exports = [
  {
    files: ['source/class/**/*.js', 'client/source/class/**/*.js'],
    plugins: {
      local: qooxdooCompatPlugin
    },
    processor: 'local/construct'
  },
  {
    files: ['eslint.config.cjs', 'Gruntfile.js', 'compile.js', 'utils/**/*.js', 'source/rest/manager/tests/*.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: globals.node
    }
  },
  {
    files: ['.github/actions/github/index.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.node
    }
  },
  ...qxBrowserConfig,
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        com: 'readonly',
        qxl: 'readonly'
      }
    }
  },
  ...compat.env({ es2021: true }),
  {
    plugins: {
      jasmine,
      'custom-elements': customElements
    },
    languageOptions: {
      ecmaVersion: 2022,
      parserOptions: { sourceType: 'module' },
      globals: {
        cv: 'readonly',
        steelseries: 'readonly',
        $: 'readonly',
        EVENT_RECORDER: 'writable',
        EventSource: 'readonly',
        Favico: 'readonly',
        jQuery: 'readonly',
        localStorage: 'readonly',
        sessionStorage: 'readonly',
        monaco: 'readonly',
        Paho: 'readonly',
        replayLog: 'readonly',
        Sentry: 'readonly',
        sprintf: 'readonly',
        svg4everybody: 'readonly',
        THREE: 'readonly',
        Worker: 'readonly',
        Node: 'readonly',
        indexedDB: 'readonly',
        URL: 'readonly',
        sinon: 'readonly',
        RSSParser: 'readonly',
        com: 'readonly',
        qxl: 'readonly',
        QxConnector: 'readonly',
        InstallTrigger: 'readonly',
        d3: 'readonly'
      }
    },
    rules: {
      ...jasmine.configs.recommended.rules,
      ...customElements.configs.minimal.rules,
      'no-warning-comments': 'off',
      'operator-linebreak': ['error', 'after', { overrides: { '?': 'before', ':': 'before' } }],
      quotes: ['error', 'single'],
      'no-multi-spaces': 'off',
      'custom-elements/valid-tag-name': 'off',
      'custom-elements/extends-correct-class': 'off'
    }
  },
  ...compat.config({
    overrides: [
      {
        files: ['source/test/karma/*.js', 'source/test/karma/karma.conf.js', 'source/test/karma/**/*.js'],
        env: { jasmine: true },
        rules: {
          'no-console': 'off',
          'no-prototype-builtins': 'off',
          'no-unused-vars': 'off',
          'jasmine/prefer-toHaveBeenCalledWith': 'off'
        }
      },
      {
        files: ['source/test/karma/karma.conf.js'],
        env: { node: true }
      },
      {
        files: ['source/test/playwright/**/*.js', 'utils/screenshots.playwright.js', 'utils/screensavers.playwright.js'],
        env: { node: true },
        rules: {
          'no-console': 'off',
          'no-prototype-builtins': 'off',
          'no-unused-vars': 'off'
        }
      },
      {
        files: ['utils/compile/**/*.js'],
        env: { node: true },
        rules: {
          'no-console': 'off',
          'no-prototype-builtins': 'off',
          'no-unused-vars': 'off',
          'jasmine/no-disabled-tests': 'off'
        }
      },
      {
        files: ['source/resource/manager/*.js'],
        env: { worker: true },
        rules: {
          'no-console': 'off',
          'no-prototype-builtins': 'off'
        },
        globals: {
          xmllint: 'readonly',
          crc32: 'readonly'
        }
      }
    ]
  }),
  {
    files: ['eslint.config.cjs', 'Gruntfile.js', 'compile.js', 'utils/**/*.js', 'source/rest/manager/tests/*.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: {
        ...globals.node,
        require: 'readonly',
        module: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly'
      }
    }
  },
  {
    files: ['source/rest/manager/tests/*.js'],
    rules: {
      'no-console': 'off',
      'jsdoc/require-jsdoc': 'off'
    }
  },
  {
    files: ['.github/actions/github/index.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.node
    },
    rules: {
      'no-console': 'off'
    }
  }
];
