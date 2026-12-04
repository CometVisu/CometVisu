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

chdir(__DIR__ . "/..");
require "vendor/autoload.php";

use OpenAPIServer\Api\DataproviderApi;
use Slim\Psr7\Factory\ServerRequestFactory;
use Slim\Psr7\Response;

$file = tempnam(sys_get_temp_dir(), "cv-address-test-");
if ($file === false) {
    throw new RuntimeException("Cannot create temporary address file");
}

try {
    $reflection = new ReflectionClass(DataproviderApi::class);
    $api = $reflection->newInstanceWithoutConstructor();
    $config = $reflection->getProperty("apiConfig");
    $config->setAccessible(true);
    $config->setValue($api, (object) [
        "addressFiles" => ["addresses" => [$file], "mainGroups" => [], "middleGroups" => []],
    ]);
    $request = (new ServerRequestFactory())->createServerRequest("GET", "http://localhost/data/addresses");
    $read = function () use ($api, $request) {
        return json_decode((string) $api->getAddresses($request, new Response(), [])->getBody(), false, 512, JSON_THROW_ON_ERROR);
    };

    $empty = $read();
    if (!is_object($empty) || get_object_vars($empty) !== []) {
        throw new RuntimeException("Empty addresses must be a JSON object");
    }

    file_put_contents($file, "[1/2/3]\nname=Light\nDPTSubId=1.001\n");
    clearstatcache(true, $file);
    $groups = $read();
    if (!is_object($groups) || !isset($groups->{" "}[0])
        || $groups->{" "}[0]->value !== "1/2/3"
        || $groups->{" "}[0]->label !== "Light"
        || $groups->{" "}[0]->hints->transform !== "DPT:1.001") {
        throw new RuntimeException("Invalid grouped address response");
    }
    echo "Grouped address tests passed\n";
} finally {
    unlink($file);
}
