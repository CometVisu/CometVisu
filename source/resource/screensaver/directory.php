<?php
// Serve images only from slideshow sources registered in the hidden configuration.
require __DIR__ . '/../config/hidden.php';

const IMAGE_TYPES = [
  'jpg' => 'image/jpeg',
  'jpeg' => 'image/jpeg',
  'jxl' => 'image/jxl',
  'png' => 'image/png',
  'gif' => 'image/gif',
  'webp' => 'image/webp',
  'avif' => 'image/avif',
  'bmp' => 'image/bmp',
];

function fail($status)
{
  http_response_code($status);
  exit;
}

// Resolve a relative path one component at a time, excluding hidden files and symlinks.
function resolveInside($root, $relative)
{
  foreach (explode('/', $relative) as $component) {
    if ($component === '' || $component[0] === '.' || strpbrk($component, "\\\0") !== false) {
      return null;
    }
    $root .= '/' . $component;
    if (is_link($root)) {
      return null;
    }
  }
  return $root;
}

function matchesImageType($path, $type)
{
  if ($type === 'image/jxl') {
    $signature = @file_get_contents($path, false, null, 0, 12);
    return is_string($signature) &&
      (substr($signature, 0, 2) === "\xFF\x0A" || $signature === "\x00\x00\x00\x0CJXL \x0D\x0A\x87\x0A");
  }
  return (@getimagesize($path)['mime'] ?? null) === $type;
}

header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$source = $_GET['source'] ?? '';
if (!is_string($source) || $source === '') {
  fail(400);
}

$config = $hidden['slideshow.directories'][$source] ?? null;
$path = $config['path'] ?? '';
if (!is_string($path) || $path === '' || $path[0] !== '/') {
  fail(404);
}

$root = realpath($path);
if ($root === false || $root === '/') {
  fail(404);
}

$subdirectory = $config['subdirectory'] ?? '';
if (strpos($subdirectory, '{clientID}') !== false) {
  $clientID = $_GET['clientID'] ?? '';
  if (!is_string($clientID) || !preg_match('/\A[A-Za-z0-9_-][A-Za-z0-9._-]*\z/', $clientID)) {
    fail(400);
  }
  $subdirectory = str_replace('{clientID}', $clientID, $subdirectory);
}
if ($subdirectory !== '') {
  $root = resolveInside($root, $subdirectory);
}
if ($root === null || !is_dir($root) || !is_readable($root)) {
  fail(404);
}

if (isset($_GET['file'])) {
  $file = $_GET['file'];
  if (!is_string($file)) {
    fail(400);
  }

  $path = resolveInside($root, $file);
  $type = IMAGE_TYPES[strtolower(pathinfo($file, PATHINFO_EXTENSION))] ?? null;
  if (!$path || !$type || !is_file($path) || !is_readable($path) ||
    !matchesImageType($path, $type)) {
    fail(404);
  }
  header('Content-Type: ' . $type);
  readfile($path);
  exit;
}

$paths = [];
$directories = new RecursiveCallbackFilterIterator(
  new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS),
  static function ($entry) {
    return $entry->getFilename()[0] !== '.' && !$entry->isLink() && $entry->isReadable();
  }
);
foreach (new RecursiveIteratorIterator($directories, RecursiveIteratorIterator::LEAVES_ONLY,
  RecursiveIteratorIterator::CATCH_GET_CHILD) as $entry) {
  if ($entry->isFile() && isset(IMAGE_TYPES[strtolower($entry->getExtension())])) {
    $paths[] = substr($entry->getPathname(), strlen($root) + 1);
  }
}

$query = ['source' => $source];
if (isset($clientID)) {
  $query['clientID'] = $clientID;
}
$images = [];
foreach ($paths as $file) {
  $query['file'] = $file;
  $images[] = '?' . http_build_query($query, '', '&', PHP_QUERY_RFC3986);
}
header('Content-Type: application/json');
echo json_encode(['images' => $images], JSON_THROW_ON_ERROR);
