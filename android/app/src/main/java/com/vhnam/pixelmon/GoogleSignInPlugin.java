package com.vhnam.pixelmon;

import androidx.core.content.ContextCompat;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

// Đăng nhập Google bằng hộp chọn tài khoản của Android (Credential Manager).
// Google chặn trang đăng nhập web bên trong WebView, nên app lấy ID token ở đây rồi
// đưa cho Firebase Auth phía JS (src/platform/cloud/cloud-save.js) để dùng lại toàn bộ phần lưu cloud.
@CapacitorPlugin(name = "GoogleSignIn")
public class GoogleSignInPlugin extends Plugin {

    // Người chơi tự đóng hộp chọn tài khoản: phía JS bỏ qua, không báo lỗi.
    private static final String CANCELED_CODE = "CANCELED";

    @PluginMethod
    public void signIn(PluginCall call) {
        String webClientId = call.getString("webClientId");
        if (webClientId == null || webClientId.isEmpty()) {
            call.reject("Google sign-in needs the web client ID of the Firebase project.");
            return;
        }
        GetCredentialRequest request = new GetCredentialRequest.Builder()
            .addCredentialOption(new GetSignInWithGoogleOption.Builder(webClientId).build())
            .build();
        CredentialManager.create(getContext()).getCredentialAsync(
            getActivity(),
            request,
            null,
            ContextCompat.getMainExecutor(getContext()),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse response) {
                    try {
                        GoogleIdTokenCredential credential = GoogleIdTokenCredential.createFrom(response.getCredential().getData());
                        JSObject result = new JSObject();
                        result.put("idToken", credential.getIdToken());
                        call.resolve(result);
                    } catch (Exception error) {   // createFrom (Kotlin) ném GoogleIdTokenParsingException mà không khai báo
                        call.reject("Google sign-in returned an unexpected credential.", error);
                    }
                }

                @Override
                public void onError(GetCredentialException error) {
                    if (error instanceof GetCredentialCancellationException) {
                        call.reject("Google sign-in was closed.", CANCELED_CODE);
                        return;
                    }
                    call.reject("Google sign-in failed: " + error.getMessage(), error);
                }
            }
        );
    }
}
