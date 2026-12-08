<?php
// php -S 用：本番の .htaccess の RewriteRule と同じ動きをさせる。
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path === '/public/mentors') {
    require dirname(__DIR__, 3) . '/public/mentors.php';
    return true;
}
return false;
