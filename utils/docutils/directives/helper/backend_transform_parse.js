#!/usr/bin/env node

/* backend_transform_parse.js
 *
 * copyright (c) 2022-2026, Christian Mayer and the CometVisu contributors.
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
 * Extract the transform information as JSON string
 */

'use strict';

function convertData( dataParsed ) {
  // postprocessing:
  // step 1: remove everything that is not needed for the documentation
  Object.keys(dataParsed[1]).forEach( key => {
    delete dataParsed[1][key].encode;
    delete dataParsed[1][key].decode;
    delete dataParsed[1][key].isMissing;
    delete dataParsed[1][key].numeric;
  });

  // step 2: replace links by data
  Object.keys(dataParsed[1]).forEach( key => {
    if ('link' in dataParsed[1][key]) {
      dataParsed[1][key] = Object.assign({}, dataParsed[1][dataParsed[1][key].link], dataParsed[1][key]);
      delete dataParsed[1][key].link;
    }
  });

  // step 3: turn inside out by placing language first
  let finalData = [
    dataParsed[0],
    {
      de: {},
      en: {}
    }
  ];
  let hasExample = false;
  Object.keys(finalData[1]).forEach( lang => {
    Object.keys(dataParsed[1]).forEach( key => {
      const keyNew = (dataParsed[0] !== '') ? (dataParsed[0] + ':' + key) : key;
      finalData[1][lang][keyNew] = Object.assign({}, dataParsed[1][key]); // just (deep) copy
      if ('lname' in finalData[1][lang][keyNew]) {     // then filter
        finalData[1][lang][keyNew].lname = finalData[1][lang][keyNew].lname[lang];
      }
      if ('example' in finalData[1][lang][keyNew]) {
        hasExample = true;
      }
    });
  });
  finalData.push(hasExample);

  // done -> write output as JSON string
  console.log(JSON.stringify(finalData));
}

const fs = require('fs');

const sourceFile = process.argv[2];

// Check if the sourceFile hasn't been provided.
if (!sourceFile) {
  // Extract the filename
  const appName = process.argv[1].split(require('path').sep).pop();

  //  Give the user an example on how to use the app.
    console.error('Missing argument! Example: %s SOURCE_FILE', appName);

    process.exit(1); // error
}

try {
  if (sourceFile.indexOf('Transform.js') > 0) {
    // special case: Transform.js
    const data = fs.readFileSync(sourceFile, 'utf8');
    const task = 'let qx={"Class":{"define":(x,y) => y.statics.registry}};' + data + ';';
    let dataParsed = eval(task);
    convertData(['',dataParsed]);
  } else {
    // normal case: backend specific transform
    // run the defer() function of the class to get the parameters it calls addTransform() with
    const data = fs.readFileSync(sourceFile, 'utf8');
    let dataParsed = null;
    const qx = { Class: { define: (name, config) => config.defer() } };
    const cv = { Transform: { addTransform: (prefix, transforms) => { dataParsed = [prefix, transforms]; } } };
    new Function('qx', 'cv', data)(qx, cv);
    if (dataParsed !== null) {
      convertData(dataParsed);
    }
  }

  process.exit(0); // success
} catch (err) {
  console.error(err);
}

process.exit(1); // error
