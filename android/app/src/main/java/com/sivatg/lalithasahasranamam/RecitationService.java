package com.sivatg.lalithasahasranamam;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Bundle;
import android.os.Looper;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.annotation.OptIn;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.ForwardingPlayer;
import androidx.media3.common.MediaItem;
import androidx.media3.common.Player;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.PlayerMessage;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;
import java.util.ArrayList;
import java.util.List;

/**
 * Background playback, lock screen, headset and remote keys. The recording is one item;
 * passage boundaries (cues, in seconds) travel in its metadata extras.
 */
@OptIn(markerClass = UnstableApi.class)
public class RecitationService extends MediaSessionService {
    static final String CUES = "cues";

    private ExoPlayer player;
    private MediaSession session;
    private double[] cues = new double[0];
    private final List<PlayerMessage> boundaries = new ArrayList<>();

    @Override
    public void onCreate() {
        super.onCreate();
        AudioAttributes speech = new AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_SPEECH)
            .build();
        player = new ExoPlayer.Builder(this)
            .setAudioAttributes(speech, true)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_LOCAL)
            .build();
        player.addListener(new Player.Listener() {
            @Override
            public void onMediaItemTransition(@Nullable MediaItem item, int reason) {
                watch(item);
            }
        });

        // Next and previous on the lock screen or remote move by passage.
        Player passages = new ForwardingPlayer(player) {
            @NonNull
            @Override
            public Player.Commands getAvailableCommands() {
                return super.getAvailableCommands().buildUpon()
                    .add(Player.COMMAND_SEEK_TO_NEXT)
                    .add(Player.COMMAND_SEEK_TO_PREVIOUS)
                    .build();
            }

            @Override
            public boolean isCommandAvailable(int command) {
                return getAvailableCommands().contains(command);
            }

            @Override
            public void seekToNext() {
                step(1);
            }

            @Override
            public void seekToPrevious() {
                step(-1);
            }
        };

        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class),
            PendingIntent.FLAG_IMMUTABLE);
        session = new MediaSession.Builder(this, passages)
            .setSessionActivity(open)
            .setCallback(new MediaSession.Callback() {
                @NonNull
                @Override
                public ListenableFuture<List<MediaItem>> onAddMediaItems(@NonNull MediaSession mediaSession,
                        @NonNull MediaSession.ControllerInfo controller, @NonNull List<MediaItem> items) {
                    List<MediaItem> resolved = new ArrayList<>();
                    for (MediaItem item : items) {
                        resolved.add(item.buildUpon().setUri(item.requestMetadata.mediaUri).build());
                    }
                    return Futures.immediateFuture(resolved);
                }
            })
            .build();
    }

    private int passage() {
        double seconds = player.getCurrentPosition() / 1000.0 + 0.05;
        int index = 0;
        while (index < cues.length - 2 && cues[index + 1] <= seconds) index++;
        return index;
    }

    private void step(int offset) {
        if (cues.length < 2) return;
        int target = Math.max(0, Math.min(cues.length - 2, passage() + offset));
        player.seekTo(Math.round(cues[target] * 1000));
    }

    /** Repeat-one loops the current passage, scheduled on the playback thread's clock. */
    private void watch(@Nullable MediaItem item) {
        for (PlayerMessage message : boundaries) message.cancel();
        boundaries.clear();
        Bundle extras = item == null ? null : item.mediaMetadata.extras;
        double[] next = extras == null ? null : extras.getDoubleArray(CUES);
        cues = next == null ? new double[0] : next;
        for (int i = 0; i + 1 < cues.length; i++) {
            long start = Math.round(cues[i] * 1000);
            boundaries.add(player.createMessage((type, payload) -> {
                    if (player.getRepeatMode() == Player.REPEAT_MODE_ONE) player.seekTo(start);
                })
                .setPosition(Math.max(start, Math.round(cues[i + 1] * 1000) - 60))
                .setDeleteAfterDelivery(false)
                .setLooper(Looper.getMainLooper())
                .send());
        }
    }

    @Nullable
    @Override
    public MediaSession onGetSession(@NonNull MediaSession.ControllerInfo controller) {
        return session;
    }

    @Override
    public void onTaskRemoved(@Nullable Intent rootIntent) {
        player.stop();
        stopSelf();
    }

    @Override
    public void onDestroy() {
        session.release();
        player.release();
        super.onDestroy();
    }
}
