package it.perpetux.sintonia.player;

import android.app.PendingIntent;
import android.content.Intent;

import androidx.annotation.NonNull;
import androidx.annotation.OptIn;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.ForwardingPlayer;
import androidx.media3.common.Player;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DefaultDataSource;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;

/**
 * Servizio di riproduzione: tiene vivo l'audio in background e fornisce notifica, schermata di blocco,
 * tasti delle cuffie e Bluetooth. I comandi "precedente/successivo" diventano salti indietro/avanti,
 * come si usa nelle app per podcast.
 */
@OptIn(markerClass = UnstableApi.class)
public class PlaybackService extends MediaSessionService {

    static ExoPlayer player;
    static MediaSession session;

    @Override
    public void onCreate() {
        super.onCreate();
        DefaultHttpDataSource.Factory http = new DefaultHttpDataSource.Factory()
                .setAllowCrossProtocolRedirects(true)
                .setUserAgent("Sintonia/0.1 (Android)")
                .setConnectTimeoutMs(15000)
                .setReadTimeoutMs(20000);
        DefaultDataSource.Factory dati = new DefaultDataSource.Factory(this, http);
        player = new ExoPlayer.Builder(this)
                .setMediaSourceFactory(new DefaultMediaSourceFactory(dati))
                .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(C.USAGE_MEDIA)
                        .setContentType(C.AUDIO_CONTENT_TYPE_SPEECH)
                        .build(), true)
                .setHandleAudioBecomingNoisy(true)
                .setSeekBackIncrementMs(getSharedPreferences("sintonia", 0).getInt("indietro", 15) * 1000L)
                .setSeekForwardIncrementMs(getSharedPreferences("sintonia", 0).getInt("avanti", 30) * 1000L)
                .setWakeMode(C.WAKE_MODE_NETWORK)
                .build();

        final ExoPlayer p = player;
        Player conSalti = new ForwardingPlayer(p) {
            @Override public void seekToPrevious() { p.seekBack(); }
            @Override public void seekToNext() { p.seekForward(); }
            @Override public void seekToPreviousMediaItem() { p.seekBack(); }
            @Override public void seekToNextMediaItem() { p.seekForward(); }
            @Override public boolean isCommandAvailable(int c) {
                if (c == COMMAND_SEEK_TO_PREVIOUS || c == COMMAND_SEEK_TO_NEXT
                        || c == COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM || c == COMMAND_SEEK_TO_NEXT_MEDIA_ITEM) return true;
                return super.isCommandAvailable(c);
            }
            @NonNull @Override public Commands getAvailableCommands() {
                return super.getAvailableCommands().buildUpon()
                        .addAll(COMMAND_SEEK_TO_PREVIOUS, COMMAND_SEEK_TO_NEXT,
                                COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM, COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)
                        .build();
            }
        };

        Intent apri = getPackageManager().getLaunchIntentForPackage(getPackageName());
        MediaSession.Builder b = new MediaSession.Builder(this, conSalti);
        if (apri != null) {
            b.setSessionActivity(PendingIntent.getActivity(this, 0, apri,
                    PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        }
        session = b.build();
    }

    @Override
    public MediaSession onGetSession(@NonNull MediaSession.ControllerInfo controllerInfo) {
        return session;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (player == null || !player.getPlayWhenReady() || player.getMediaItemCount() == 0) {
            stopSelf();
        }
    }

    @Override
    public void onDestroy() {
        if (session != null) {
            session.getPlayer().release();
            session.release();
            session = null;
            player = null;
        }
        super.onDestroy();
    }
}
