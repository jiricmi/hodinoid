// PROTOTYPE, throwaway (#77): does the Timer's notification hold up on the phone?
package hodinoid.timernotification

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private const val ID = 1

/** What is shown is kept here too, as it must be posted again without JavaScript. */
internal object TimerNotification {
  var onStop: (() -> Unit)? = null

  fun prefs(context: Context) = context.getSharedPreferences("timer-notification", Context.MODE_PRIVATE)

  fun log(context: Context, text: String) {
    val line = SimpleDateFormat("dd.MM. HH:mm:ss", Locale.ROOT).format(Date()) + "  " + text
    val lines = prefs(context).getString("log", "")!!.lines().filter { it.isNotEmpty() }
    prefs(context).edit().putString("log", (listOf(line) + lines).take(200).joinToString("\n")).commit()
  }

  fun showing(context: Context) =
    context.getSystemService(NotificationManager::class.java).activeNotifications.any { it.id == ID }

  fun post(context: Context, why: String) {
    val prefs = prefs(context)
    if (!prefs.contains("start")) return log(context, "$why: no Timer, not posted")
    val manager = context.getSystemService(NotificationManager::class.java)
    if (!manager.areNotificationsEnabled()) return log(context, "$why: notifications not allowed, not posted")
    val start = prefs.getLong("start", 0)
    val description = prefs.getString("description", "")!!
    val running = prefs.getString("running", "")!!
    val stop = prefs.getString("stop", "")!!

    // "low": silent, stock Android hides it on the lock screen. "default": normal importance, no sound or vibration
    val quiet = prefs.getString("importance", "low") == "low"
    val channel = if (quiet) "timer" else "timer-default"
    manager.createNotificationChannel(
      NotificationChannel(
        channel, prefs.getString("channel", "") + if (quiet) " (low)" else " (default)",
        if (quiet) NotificationManager.IMPORTANCE_LOW else NotificationManager.IMPORTANCE_DEFAULT,
      ).apply {
        setShowBadge(false)
        setSound(null, null)
        enableVibration(false)
      },
    )

    val open = PendingIntent.getActivity(
      context, 0, context.packageManager.getLaunchIntentForPackage(context.packageName)!!,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    val swiped = PendingIntent.getBroadcast(
      context, 0, Intent(context, SwipedReceiver::class.java), PendingIntent.FLAG_IMMUTABLE,
    )

    fun build(text: String, public: Notification?): Notification =
      NotificationCompat.Builder(context, channel)
        .setSmallIcon(R.drawable.timer_notification)
        .setColor(context.getColor(R.color.timer_accent))
        .setStyle(NotificationCompat.DecoratedCustomViewStyle())
        .setCustomContentView(view(context, R.layout.timer_collapsed, start, text, null))
        .setCustomBigContentView(view(context, R.layout.timer_expanded, start, text, stop))
        .setContentTitle(text) // for TalkBack and watches
        .setContentIntent(open)
        .setDeleteIntent(swiped)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(quiet)
        .setShowWhen(false)
        .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
        .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
        .apply { if (public != null) setPublicVersion(public) }
        .build()

    val text = description.ifEmpty { running }
    
    manager.notify(ID, build(text, build(running, null)))
    log(context, "$why: posted (${if (quiet) "low" else "default"})")
  }

  private fun view(context: Context, layout: Int, start: Long, text: String, stop: String?): RemoteViews {
    val views = RemoteViews(context.packageName, layout)
    val elapsed = System.currentTimeMillis() - start
    if (elapsed >= 0) {
      views.setChronometer(R.id.time, SystemClock.elapsedRealtime() - elapsed, null, true)
    } else {
      views.setViewVisibility(R.id.time, View.GONE) // the clock is before the start
    }
    views.setTextViewText(R.id.description, text)
    if (stop != null) {
      views.setTextViewText(R.id.stop, stop)
      views.setOnClickPendingIntent(
        R.id.stop,
        PendingIntent.getActivity(
          context, 1, Intent(context, StopActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
          PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        ),
      )
    }
    return views
  }

  fun hide(context: Context) {
    prefs(context).edit().remove("start").remove("stoppedAt").commit()
    context.getSystemService(NotificationManager::class.java).cancel(ID)
    log(context, "hidden")
  }
}

/** Without UI: keeps the moment of Stop and opens the app. Never straight to MainActivity, see #70. */
class StopActivity : Activity() {
  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    TimerNotification.prefs(this).edit().putLong("stoppedAt", System.currentTimeMillis()).commit()
    TimerNotification.log(this, "STOP stored")
    startActivity(packageManager.getLaunchIntentForPackage(packageName))
    TimerNotification.onStop?.invoke()
    finish()
  }
}

class SystemReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val what = intent.action?.substringAfterLast('.') ?: return
    when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> TimerNotification.post(context, what)
      // Only when showing: one swiped away must not come back because of the clock
      Intent.ACTION_TIME_CHANGED ->
        if (TimerNotification.showing(context)) TimerNotification.post(context, what)
        else TimerNotification.log(context, "$what: not showing, left alone")
      else -> TimerNotification.log(context, "$what: nothing to do")
    }
  }
}

class SwipedReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) = TimerNotification.log(context, "swiped away")
}
