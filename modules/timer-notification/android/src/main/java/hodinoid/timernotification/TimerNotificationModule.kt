package hodinoid.timernotification

import android.content.Context
import android.os.Build
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TimerNotificationModule : Module() {
  private val context: Context
    get() = (appContext.reactContext ?: throw Exceptions.ReactContextLost()).applicationContext

  override fun definition() = ModuleDefinition {
    Name("TimerNotification")
    Events("stop")

    OnCreate { TimerNotification.onStop = { sendEvent("stop") } }
    OnDestroy { TimerNotification.onStop = null }

    Function("show") { start: Double, texts: Map<String, String>, why: String ->
      val edit = TimerNotification.prefs(context).edit().putLong("start", start.toLong())
      for (key in listOf("description", "running", "stop", "channel", "importance")) edit.putString(key, texts[key] ?: "")
      edit.commit()
      TimerNotification.post(context, why)
    }
    Function("repost") { why: String -> TimerNotification.post(context, why) }
    Function("hide") { TimerNotification.hide(context) }
    Function("takeStop") {
      val prefs = TimerNotification.prefs(context)
      val at = prefs.getLong("stoppedAt", 0)
      prefs.edit().remove("stoppedAt").commit()
      if (at == 0L) null else at.toDouble()
    }
    Function("state") {
      val prefs = TimerNotification.prefs(context)
      mapOf(
        "start" to if (prefs.contains("start")) prefs.getLong("start", 0).toDouble() else null,
        "showing" to TimerNotification.showing(context),
        "phone" to "${Build.MANUFACTURER} ${Build.MODEL}, Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})",
        "log" to prefs.getString("log", ""),
      )
    }
    Function("note") { text: String -> TimerNotification.log(context, text) }
  }
}
