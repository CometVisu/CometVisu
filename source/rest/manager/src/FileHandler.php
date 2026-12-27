<?php
/* FileHandler.php
 *
 * Copyright (c) 2010-2026, Christian Mayer and the CometVisu contributors.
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


namespace OpenAPIServer;

use Exception;
use DateTime;

class FileHandler
{
    /**
     * Create a new file
     * @param $file {String} path to file
     * @param $content
     * @param $options {Map}
     */
    public static function createFile($file, $content, $hash, $options = null)
    {
        if (file_exists($file) && empty($options["force"])) {
            throw new Exception("File already exists", 406);
        } else {
            FileHandler::saveFile($file, $content, $hash);
            if (str_contains($file, "visu_config") && str_ends_with($file, ".xml") && str_contains($content, "visu_config_tile.xsd")) {
                // make sure that the custom_visu_config.xsd file is copied to the config folder, so that the manager can create a default file if it is missing
                $apiConfig = include "config.php";
                $customVisuConfigXsd = $apiConfig->resourcesDir . "/custom_visu_config.xsd";
                if (file_exists($customVisuConfigXsd)) {
                    $target = $apiConfig->configDir . "/custom_visu_config.xsd";
                    if (!file_exists($target)) {
                        copy($customVisuConfigXsd, $target);
                    }
                }
            }
        }
    }

    public static function createFolder($folder)
    {
        if (file_exists($folder)) {
            throw new Exception("Folder already exists", 406);
        } else {
            try {
                mkdir($folder, 0777, true);
            } catch (Exception $e) {
                throw new Exception($e->getMessage(), 405);
            }
        }
    }

    public static function rename($sourcePath, $targetPath)
    {
        try {
            return rename($sourcePath, $targetPath);
        } catch (Exception $e) {
            throw new Exception($e->getMessage(), 405);
        }
    }

    public static function copy($sourcePath, $targetPath)
    {
        try {
            return copy($sourcePath, $targetPath);
        } catch (Exception $e) {
            throw new Exception($e->getMessage(), 405);
        }
    }

    public static function saveFile($file, $content, $hash)
    {
        $apiConfig = include "config.php";
        $contentHash = sprintf("%u", crc32($content));
        if ($hash) {
            if ($hash !== "ignore" && $hash != $contentHash) {
                // data has been corrupted during transport
                throw new Exception(
                    "data has been corrupted during transport" .
                        $hash .
                        " !=" .
                        sprintf("%u", $contentHash),
                    405
                );
            }
        }
        $backupFilename = "";
        $backupSuffix = rand();
        $backup = false;
        foreach ($apiConfig->backupOnChange as $b) {
            if (preg_match($b, $file) === 1) {
                $backup = true;
                break;
            }
        }
        $fileExists = file_exists($file);
        if ($backup && $fileExists) {
            // store permanent backup of existing file before change
            $parts = explode(".", basename($file));
            $suffix = array_pop($parts);
            $now = date("YmdHis");
            $backupFilename = join(".", $parts) . "-" . $now . "." . $suffix;
            $target = $apiConfig->backupFolder . "/" . $backupFilename;
            if (!copy($file, $target)) {
                throw new Exception(
                    "backup failed, please check if the backup folder is writeable",
                    405
                );
            }
        }
        if ($fileExists) {
            // 1. create backup of existing file (this is just a temporary backup
            copy($file, $file . $backupSuffix);
        }
        // 2. write new content
        if (file_put_contents($file, $content) === false) {
            if ($fileExists) {
                // delete the temporary copy
                unlink($file . $backupSuffix);
            }
            throw new Exception("file not written", 405);
        } else {
            // 3. check hash of written file
            $writtenContent = file_get_contents($file);
            $newHash = sprintf("%u", crc32($writtenContent));
            if ($newHash !== $contentHash) {
                // something went wrong -> restore old file content
                if ($fileExists) {
                    copy($file . $backupSuffix, $file);
                    if ($backupFilename) {
                        // no changes no need for backup file
                        unlink($backupFilename);
                    }
                    // delete the temporary copy
                    unlink($file . $backupSuffix);
                }
                throw new Exception("hash mismatch on written content", 405);
            }
        }
        if ($fileExists) {
            unlink($file . $backupSuffix);
        }
    }

    /**
     * Delete a file from filesystem by either moving it to the trash folder or deleting it directly.
     * @param $file {String} absolute path to file that should be deleted
     * @param $force {Boolean} if true delete directly, no moving to trash
     */
    public static function deleteFile($file, $force)
    {
        if (file_exists($file)) {
            $apiConfig = include "config.php";
            try {
                if (
                    !$force &&
                    !str_starts_with($file, $apiConfig->trashFolder)
                ) {
                    $relDir = substr(
                        dirname($file),
                        strlen($apiConfig->configDir)
                    );
                    $filename = basename($file);
                    if (!file_exists($apiConfig->trashFolder)) {
                        mkdir($apiConfig->trashFolder);
                    }
                    $trashFile =
                        $apiConfig->trashFolder .
                        "/" .
                        $relDir .
                        "/" .
                        $filename;
                    if (file_exists($trashFile)) {
                        // delete old trash file with same name
                        unlink($trashFile);
                    }
                    rename($file, $trashFile);
                } else {
                    unlink($file);
                }
            } catch (Exception $e) {
                throw new Exception($e->getMessage(), 405);
            }
        }
    }

    public static function deleteFolder($folder, $force)
    {
        if (file_exists($folder)) {
            $apiConfig = include "config.php";
            try {
                if (
                    !$force &&
                    !str_starts_with($folder, $apiConfig->trashFolder)
                ) {
                    $relDir = substr($folder, strlen($apiConfig->tconfigDir));
                    if (!file_exists($apiConfig->trashFolder)) {
                        mkdir($apiConfig->trashFolder);
                    }
                    $baseTrashFile = $apiConfig->trashFolder . "/" . $relDir;
                    $trashFile = $baseTrashFile;
                    $index = 1;
                    while (file_exists($trashFile)) {
                        $trashFile = $baseTrashFile - "-" - $index++;
                    }
                    if (rename($folder, $trashFile) === false) {
                        throw new Exception("Folder could not be deleted", 406);
                    }
                } else {
                    if ($force === true || FileHandler::isEmptyDir($folder)) {
                        if (rmdir($folder) === false) {
                            throw new Exception(
                                "Folder could not be deleted",
                                406
                            );
                        }
                    } else {
                        throw new Exception("Folder not empty", 406);
                    }
                }
            } catch (Exception $e) {
                throw new Exception($e->getMessage(), 406);
            }
        }
    }

    public static function isEmptyDir($path)
    {
        return count(scandir($path)) <= 2;
    }

    /**
     * Find out which structure a config file is made for. Only the beginning of the file is read.
     * @param $file {String} absolute path to file
     * @return {String|null} "pure", "tile" or null if this is no config file or the structure is unknown
     */
    public static function getConfigStructure($file)
    {
        if (preg_match('/^visu_config.*\.xml$/', basename($file)) !== 1 || !is_file($file) || !is_readable($file)) {
            return null;
        }
        $content = file_get_contents($file, false, null, 0, 8192);
        // there might be a comment with other elements before the root element
        $content = preg_replace('/<!--.*?(-->|$)/sD', "", $content ?: "");
        if (!$content || preg_match('/<([a-z][\w.:-]*)/i', $content, $match) !== 1) {
            return null;
        }
        $structures = ["pages" => "pure", "config" => "tile"];
        return $structures[$match[1]] ?? null;
    }

    public static function getMimeTypeFromSuffix($fsPath)
    {
        $parts = explode(".", $fsPath);
        $suffix = array_pop($parts);
        switch ($suffix) {
            case "xml":
                return "text/xml";
            case "html":
                return "text/html";
            case "jpg":
            case "jpeg":
                return "image/jpg";
            case "png":
                return "image/png";
            case "gif":
                return "image/gif";
            case "js":
                return "text/javascript";
            case "php":
                return "application/x-httpd-php";
            case "css":
                return "text/css";
            case "svg":
                return "application/svg+xml";
            default:
                return "text/plain";
        }
    }
}
