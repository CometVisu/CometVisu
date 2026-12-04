# php-base - PHP Slim 4 Server library for CometVisu Manager backend

* [OpenAPI Generator](https://openapi-generator.tech)
* [Slim 4 Documentation](https://www.slimframework.com/docs/v4/)

This server has been generated with [Slim PSR-7](https://github.com/slimphp/Slim-Psr7) implementation.

## Requirements

* Web server with URL rewriting
* PHP 7.4 or newer

This package contains `.htaccess` for Apache configuration.
If you use another server(Nginx, HHVM, IIS, lighttpd) check out [Web Servers](https://www.slimframework.com/docs/v3/start/web-servers.html) doc.

## Installation via [Composer](https://getcomposer.org/)

Navigate into your project's root directory and execute the bash command shown below.
This command downloads the Slim Framework and its third-party dependencies into your project's `vendor/` directory.
```bash
$ composer install
```

## Add configs

Application requires at least one config file(`config/dev/config.inc.php` or `config/prod/config.inc.php`). You can use [config/dev/example.inc.php](config/dev/example.inc.php) as starting point.

## Start devserver

Run the following command in terminal to start localhost web server, assuming `./php-slim-server/public/` is public-accessible directory with `index.php` file:
```bash
$ php -S localhost:8888 -t php-slim-server/public
```
> **Warning** This web server was designed to aid application development.
> It may also be useful for testing purposes or for application demonstrations that are run in controlled environments.
> It is not intended to be a full-featured web server. It should not be used on a public network.

## Tests

Run the filesystem creation regression tests with:

```bash
php tests/fs-create.php
php tests/config-options.php
php tests/addresses.php
```

### REST conformance client

With Node.js 24 or newer, run the same client against either implementation.
Supply the API base URL, not a particular endpoint:

```bash
node tests/rest-client.js http://localhost:8080/rest/manager/index.php
node tests/rest-client.js http://localhost:8080/rest/cv --backend openhab --isolated
```

By default only read-only checks run. The exit code is nonzero for failures **or
skipped checks**, so this mode cannot be mistaken for full conformance. Supply
an authentication header when needed using `CV_REST_AUTHORIZATION`, for example
`CV_REST_AUTHORIZATION='Bearer ...'`. Do not put credentials in the URL.
Select `--backend openhab` for openHAB, including when using a reverse proxy;
the default is `--backend php`. This selection determines the expected Influx
behavior and does not infer the implementation from the URL or responses.

`--isolated` explicitly confirms that the target is a disposable, exclusive
test installation, with no concurrent changes. It exercises filesystem and
hidden-configuration writes, proxy methods and Influx providers. The `.trash`
directory must already exist and be readable; otherwise filesystem writes are
skipped. Test files and trash entries have unique names and are removed and
checked after the run. The hidden configuration is snapshotted and restored
through the API, but the implementations rewrite `hidden.php`: its original
bytes, metadata and concurrent changes cannot be preserved. Never use this mode
on a production installation. A server crash, disconnect, forced termination,
or a faulty implementation can prevent cleanup; inspect reported cleanup
failures and discard or reset the test installation if necessary.

If preflight reports that `.trash` is missing, create that directory in the
test installation's configuration folder before rerunning the client. The
client does not create it because removing it again is not supported reliably
by both implementations. Configuration readback is retried for up to five
seconds; a warning identifies delayed visibility, which can be caused by a
server-side PHP cache. Failures identify the actual request and HTTP status;
response bodies from hidden configuration are not printed.

The client starts a temporary HTTP fixture for proxy and Influx requests.
Normally the API server must be able to reach the client at `127.0.0.1`. For a
remote test server, use `--fixture-bind <local-address> --fixture-host
<address-reachable-from-server>` and ensure its dynamically selected TCP port
is reachable. Only expose the fixture on a trusted test network. Proxy and
provider assertions use the reference implementation's response shapes. For
openHAB, the three unsupported Influx endpoints must instead return empty
arrays and must not query the fixture. Other deviations are failures, not silently accepted. The checks cover every
documented operation, but not every combination of optional parameters (for
example proxy authentication and TLS settings).
Filesystem entry types accept both the reference implementation's `dir`/`file`
and the OpenAPI schema's `DIR`/`FILE`; the manager normalizes either form.
Addresses are returned as an object of group names mapped to arrays of entries;
each entry's optional `hints` is an object, for example
`{"transform":"OH:switch"}`. An empty address response is `{}`.
For Influx tags, the reference and editor use a map of tag names to value
arrays, rather than the array currently specified in OpenAPI.

Run the client regression tests with:

```bash
node --test tests/rest-client.test.js
```

### PHPUnit

This package uses PHPUnit 8 or 9(depends from your PHP version) for unit testing.
[Test folder](tests) contains templates which you can fill with real test assertions.
How to write tests read at [2. Writing Tests for PHPUnit - PHPUnit 8.5 Manual](https://phpunit.readthedocs.io/en/8.5/writing-tests-for-phpunit.html).

#### Run

Command | Target
---- | ----
`$ composer test` | All tests
`$ composer test-models` | Models tests

#### Config

Package contains fully functional config `./phpunit.xml.dist` file. Create `./phpunit.xml` in root folder to override it.

Quote from [3. The Command-Line Test Runner — PHPUnit 8.5 Manual](https://phpunit.readthedocs.io/en/8.5/textui.html#command-line-options):

> If phpunit.xml or phpunit.xml.dist (in that order) exist in the current working directory and --configuration is not used, the configuration will be automatically read from that file.

### PHP CodeSniffer

[PHP CodeSniffer Documentation](https://github.com/squizlabs/PHP_CodeSniffer/wiki). This tool helps to follow coding style and avoid common PHP coding mistakes.

#### Run

```bash
$ composer phpcs
```

#### Config

Package contains fully functional config `./phpcs.xml.dist` file. It checks source code against PSR-1 and PSR-2 coding standards.
Create `./phpcs.xml` in root folder to override it. More info at [Using a Default Configuration File](https://github.com/squizlabs/PHP_CodeSniffer/wiki/Advanced-Usage#using-a-default-configuration-file)

### PHPLint

[PHPLint Documentation](https://github.com/overtrue/phplint). Checks PHP syntax only.

#### Run

```bash
$ composer phplint
```

## Show errors

Switch on option in your application config file like:
```diff
 return [
     'slimSettings' => [
-        'displayErrorDetails' => false,
+        'displayErrorDetails' => true,
         'logErrors' => true,
         'logErrorDetails' => true,
     ],
```

## Mock Server
For a quick start uncomment [mocker middleware options](config/dev/example.inc.php#L67-L94) in your application config file.

Used packages:
* [Openapi Data Mocker](https://github.com/ybelenko/openapi-data-mocker) - first implementation of OAS3 fake data generator.
* [Openapi Data Mocker Server Middleware](https://github.com/ybelenko/openapi-data-mocker-server-middleware) - PSR-15 HTTP server middleware.
* [Openapi Data Mocker Interfaces](https://github.com/ybelenko/openapi-data-mocker-interfaces) - package with mocking interfaces.

## API Endpoints

All URIs are relative to *http://localhost*

> Important! Do not modify abstract API controllers directly! Instead extend them by implementation classes like:

```php
// src/Api/PetApi.php

namespace OpenAPIServer\Api;

use OpenAPIServer\Api\AbstractPetApi;

class PetApi extends AbstractPetApi
{

    public function addPet($request, $response, $args)
    {
        // your implementation of addPet method here
    }
}
```

Place all your implementation classes in `./src` folder accordingly.
For instance, when abstract class located at `./lib/Api/AbstractPetApi.php` you need to create implementation class at `./src/Api/PetApi.php`.

Class | Method | HTTP request | Description
------------ | ------------- | ------------- | -------------
*AbstractConfigApi* | **saveHiddenConfig** | **PUT** /config/hidden | Save the hidden config
*AbstractConfigApi* | **createHiddenConfig** | **POST** /config/hidden/{section}/{key} | Creates a new config option
*AbstractConfigApi* | **deleteHiddenConfig** | **DELETE** /config/hidden/{section}/{key} | Delete config option
*AbstractConfigApi* | **getHiddenConfig** | **GET** /config/hidden/{section}/{key} | Provides the value of a config option
*AbstractConfigApi* | **updateHiddenConfig** | **PUT** /config/hidden/{section}/{key} | Changes the value of an existing config option
*AbstractDataproviderApi* | **getAddresses** | **GET** /data/addresses | Returns available addresses grouped by category.
*AbstractDataproviderApi* | **getDesigns** | **GET** /data/designs | Returns the list of available designs.
*AbstractDataproviderApi* | **getInfluxDBFields** | **GET** /data/influxdbfields | Returns the list of available influx database fields.
*AbstractDataproviderApi* | **getInfluxDBTags** | **GET** /data/influxdbtags | Returns the list of available influx database tags.
*AbstractDataproviderApi* | **getInfluxDBs** | **GET** /data/influxdbs | Returns the list of available influx databases.
*AbstractDataproviderApi* | **getRRDs** | **GET** /data/rrds | Returns the list of available RRDs.
*AbstractFsApi* | **checkEnvironment** | **GET** /fs/check | Check filesystem environment (access rights, etc)
*AbstractFsApi* | **create** | **POST** /fs | Create a new file or folder on the host
*AbstractFsApi* | **delete** | **DELETE** /fs | Deletes a file/folder
*AbstractFsApi* | **copy** | **PUT** /fs/copy | Copy folder or file to a new place
*AbstractFsApi* | **move** | **PUT** /fs/move | Move folder or file to a new place
*AbstractFsApi* | **read** | **GET** /fs | Return directory listing or file content
*AbstractFsApi* | **update** | **PUT** /fs | Update an existing file
*AbstractRequestproxyApi* | **deleteProxied** | **DELETE** /proxy | 
*AbstractRequestproxyApi* | **getProxied** | **GET** /proxy | 
*AbstractRequestproxyApi* | **postProxied** | **POST** /proxy | 
*AbstractRequestproxyApi* | **putProxied** | **PUT** /proxy | 


## Models


