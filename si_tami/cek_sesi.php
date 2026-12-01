<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

function sudahLogin(): bool {
    return !empty($_SESSION['login_user']);
}

function wajibLoginJson(): void {
    if (!sudahLogin()) {
        http_response_code(401);
        header('Content-Type: application/json');
        echo json_encode([
            'sukses' => false,
            'pesan' => 'Silakan masuk terlebih dahulu melalui laman login.'
        ]);
        exit;
    }
}
?>