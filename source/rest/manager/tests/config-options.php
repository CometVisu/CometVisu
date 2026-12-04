<?php
/*
 * Copyright (c) 2026, Christian Mayer and the CometVisu contributors.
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

require __DIR__ . "/../vendor/autoload.php";

use OpenAPIServer\Api\ConfigApi;
use Slim\Psr7\Factory\ServerRequestFactory;
use Slim\Psr7\Factory\StreamFactory;
use Slim\Psr7\Response;

$file = tempnam(sys_get_temp_dir(), "cv-config-test-");
if ($file === false) {
    throw new RuntimeException("Cannot create temporary configuration");
}

try {
    $reflection = new ReflectionClass(ConfigApi::class);
    $api = $reflection->newInstanceWithoutConstructor();
    $configFile = $reflection->getProperty("configFile");
    $configFile->setAccessible(true);
    $configFile->setValue($api, $file);
    $hiddenProperty = $reflection->getProperty("hidden");
    $hiddenProperty->setAccessible(true);
    $hiddenProperty->setValue($api, ["section" => ["existing" => "original"]]);
    $factory = new ServerRequestFactory();
    $streams = new StreamFactory();
    $args = ["section" => "section", "key" => "option"];
    $request = function ($method, $value) use ($factory, $streams) {
        return $factory->createServerRequest($method, "http://localhost/config/hidden/section/option")
            ->withHeader("Content-Type", "text/plain")
            ->withBody($streams->createStream($value));
    };
    $check = function ($condition, $message) {
        if (!$condition) {
            throw new RuntimeException($message);
        }
    };
    $read = function () use ($api, $factory, $args) {
        $response = $api->getHiddenConfig($factory->createServerRequest("GET", "http://localhost/"), new Response(), $args);
        if ($response->getStatusCode() !== 200) {
            throw new RuntimeException("Option could not be read");
        }
        return json_decode((string) $response->getBody(), true, 512, JSON_THROW_ON_ERROR);
    };

    $created = "created 'value' \\path\nsecond line";
    $response = $api->createHiddenConfig($request("POST", $created), new Response(), $args);
    $check($response->getStatusCode() === 200, "Create failed");
    $check($read() === $created, "Created text did not round-trip");
    $check($api->createHiddenConfig($request("POST", "duplicate"), new Response(), $args)->getStatusCode() === 406, "Duplicate accepted");
    $check($read() === $created, "Duplicate changed existing value");

    foreach (["updated 'value' \\path", "", "0"] as $value) {
        $response = $api->updateHiddenConfig($request("PUT", $value), new Response(), $args);
        $check($response->getStatusCode() === 200, "Update failed");
        $check($read() === $value, "Updated text did not round-trip");
    }

    $hidden = null;
    include $file;
    $check($hidden === ["section" => ["existing" => "original", "option" => "0"]], "Unrelated configuration changed");
    $quotedArgs = ["section" => "section's", "key" => "option's"];
    $check($api->createHiddenConfig($request("POST", "first"), new Response(), $quotedArgs)->getStatusCode() === 200, "Quoted option creation failed");
    $check($api->updateHiddenConfig($request("PUT", "updated"), new Response(), $quotedArgs)->getStatusCode() === 200, "Quoted option update failed");
    $hidden = null;
    include $file;
    $check($hidden["section's"]["option's"] === "updated", "Quoted section and key did not round-trip");
    echo "Hidden configuration option tests passed\n";
} finally {
    unlink($file);
}
