package com.sivatg.lalithasahasranamam;

import android.app.UiModeManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Window;
import android.view.WindowManager;
import androidx.annotation.NonNull;
import androidx.annotation.OptIn;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.common.util.concurrent.ListenableFuture;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.function.Consumer;

/** Bridges the web listening stage to {@link RecitationService}. */
@CapacitorPlugin(name = "Recitation")
@OptIn(markerClass = UnstableApi.class)
public class RecitationPlugin extends Plugin implements Player.Listener {
    private final Handler main = new Handler(Looper.getMainLooper());
    private ListenableFuture<MediaController> future;
    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            MediaController player = connected();
            if (player == null || !player.isPlaying()) return;
            emit(player, false);
            main.postDelayed(this, 200);
        }
    };

    private MediaController connected() {
        if (future == null || !future.isDone() || future.isCancelled()) return null;
        try {
            return future.get();
        } catch (Exception error) {
            return null;
        }
    }

    /** Runs on the main thread once the controller is connected; calls keep their order. */
    private void withPlayer(PluginCall call, Consumer<MediaController> action) {
        main.post(() -> {
            if (future == null) {
                SessionToken token = new SessionToken(getContext(),
                    new ComponentName(getContext(), RecitationService.class));
                future = new MediaController.Builder(getContext(), token).buildAsync();
                future.addListener(() -> {
                    MediaController player = connected();
                    if (player != null) player.addListener(this);
                }, ContextCompat.getMainExecutor(getContext()));
            }
            future.addListener(() -> {
                MediaController player = connected();
                if (player == null) {
                    future = null;
                    call.reject("The audio service is unavailable");
                    return;
                }
                action.accept(player);
                call.resolve();
            }, ContextCompat.getMainExecutor(getContext()));
        });
    }

    private JSObject snapshot(MediaController player, boolean ended) {
        JSObject state = new JSObject();
        state.put("playing", player.isPlaying());
        state.put("position", player.getCurrentPosition() / 1000.0);
        state.put("ended", ended);
        return state;
    }

    private void emit(MediaController player, boolean ended) {
        notifyListeners("state", snapshot(player, ended));
    }

    @Override
    public void onIsPlayingChanged(boolean playing) {
        MediaController player = connected();
        if (player == null) return;
        emit(player, false);
        main.removeCallbacks(tick);
        if (playing) main.post(tick);
    }

    @Override
    public void onPlaybackStateChanged(int playbackState) {
        MediaController player = connected();
        if (player != null && playbackState == Player.STATE_ENDED) {
            player.pause();
            emit(player, true);
        }
    }

    @Override
    public void onPositionDiscontinuity(@NonNull Player.PositionInfo from, @NonNull Player.PositionInfo to, int reason) {
        MediaController player = connected();
        if (player != null) emit(player, false);
    }

    @Override
    public void onPlayerError(@NonNull PlaybackException error) {
        JSObject state = new JSObject();
        state.put("playing", false);
        state.put("position", 0);
        state.put("error", true);
        notifyListeners("state", state);
    }

    private byte[] asset(String path) {
        try (InputStream in = getContext().getAssets().open("public/" + path);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            for (int read; (read = in.read(buffer)) > 0; ) out.write(buffer, 0, read);
            return out.toByteArray();
        } catch (IOException error) {
            return null;
        }
    }

    @PluginMethod
    public void load(PluginCall call) {
        String src = call.getString("src");
        JSArray list = call.getArray("cues");
        if (src == null || list == null) {
            call.reject("src and cues are required");
            return;
        }
        double[] cues = new double[list.length()];
        for (int i = 0; i < cues.length; i++) cues[i] = list.optDouble(i);
        Bundle extras = new Bundle();
        extras.putDoubleArray(RecitationService.CUES, cues);

        Uri uri = Uri.parse("asset:///public/" + src);
        MediaMetadata.Builder metadata = new MediaMetadata.Builder()
            .setTitle(call.getString("album", "Devī Pārāyaṇa"))
            .setArtist("Devī Pārāyaṇa")
            .setExtras(extras);
        byte[] artwork = asset(call.getString("artwork", ""));
        if (artwork != null) metadata.setArtworkData(artwork, MediaMetadata.PICTURE_TYPE_FRONT_COVER);
        MediaItem item = new MediaItem.Builder()
            .setUri(uri)
            .setRequestMetadata(new MediaItem.RequestMetadata.Builder().setMediaUri(uri).build())
            .setMediaMetadata(metadata.build())
            .build();

        long position = Math.round(call.getDouble("position", 0.0) * 1000);
        float rate = call.getFloat("rate", 1f);
        withPlayer(call, player -> {
            player.pause();
            player.setMediaItem(item, position);
            player.setPlaybackSpeed(rate);
            player.prepare();
        });
    }

    @PluginMethod
    public void play(PluginCall call) {
        withPlayer(call, player -> {
            if (player.getPlaybackState() == Player.STATE_IDLE) player.prepare();
            player.play();
        });
    }

    @PluginMethod
    public void pause(PluginCall call) {
        withPlayer(call, Player::pause);
    }

    @PluginMethod
    public void seek(PluginCall call) {
        long position = Math.round(call.getDouble("position", 0.0) * 1000);
        withPlayer(call, player -> player.seekTo(position));
    }

    @PluginMethod
    public void setRate(PluginCall call) {
        float rate = call.getFloat("rate", 1f);
        withPlayer(call, player -> player.setPlaybackSpeed(rate));
    }

    @PluginMethod
    public void setRepeat(PluginCall call) {
        boolean repeat = call.getBoolean("repeat", false);
        withPlayer(call, player -> player.setRepeatMode(repeat ? Player.REPEAT_MODE_ONE : Player.REPEAT_MODE_OFF));
    }

    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> {
            if (future == null) {
                call.resolve();
                return;
            }
            withPlayer(call, player -> {
                player.stop();
                player.clearMediaItems();
            });
        });
    }

    @PluginMethod
    public void state(PluginCall call) {
        main.post(() -> {
            MediaController player = connected();
            if (player == null) {
                call.reject("Nothing is loaded");
                return;
            }
            call.resolve(snapshot(player, false));
            if (player.isPlaying()) {
                main.removeCallbacks(tick);
                main.post(tick);
            }
        });
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    @PluginMethod
    public void immersive(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
            bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            if (on) bars.hide(WindowInsetsCompat.Type.systemBars());
            else bars.show(WindowInsetsCompat.Type.systemBars());
            call.resolve();
        });
    }

    @PluginMethod
    public void device(PluginCall call) {
        UiModeManager modes = (UiModeManager) getContext().getSystemService(Context.UI_MODE_SERVICE);
        JSObject info = new JSObject();
        info.put("tv", modes.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION);
        call.resolve(info);
    }

    @Override
    protected void handleOnDestroy() {
        main.removeCallbacks(tick);
        if (future != null) MediaController.releaseFuture(future);
        future = null;
    }
}
