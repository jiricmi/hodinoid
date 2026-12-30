package hodinoid.backupfolder

import android.net.Uri
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import android.system.ErrnoException
import android.system.Os
import android.system.OsConstants
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.FileOutputStream
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Files directly in a folder from the system picker, by name, off the JS thread. */
class BackupFolderModule : Module() {
  private val resolver
    get() = (appContext.reactContext ?: throw Exceptions.ReactContextLost()).contentResolver

  override fun definition() = ModuleDefinition {
    Name("BackupFolder")

    AsyncFunction("label") Coroutine { folder: Uri ->
      withContext(Dispatchers.IO) { label(folder) }
    }

    AsyncFunction("names") Coroutine { folder: Uri ->
      withContext(Dispatchers.IO) { children(folder).map { it.first } }
    }

    AsyncFunction("read") Coroutine { folder: Uri, name: String ->
      withContext(Dispatchers.IO) {
        val file = find(folder, name) ?: throw IOException("No $name in the folder")
        val input = resolver.openInputStream(file) ?: throw IOException("Can't open $name")
        // Strictly: damaged bytes must not pass as text with a few odd characters
        input.use { it.readBytes().decodeToString(throwOnInvalidSequence = true) }
      }
    }

    AsyncFunction("write") Coroutine { folder: Uri, name: String, text: String ->
      withContext(Dispatchers.IO) {
        val file = find(folder, name) ?: create(folder, name)
        // "wt", as "w" leaves the old tail in a file that gets shorter
        val descriptor = resolver.openFileDescriptor(file, "wt") ?: throw IOException("Can't open $name")
        descriptor.use {
          FileOutputStream(it.fileDescriptor).use { output ->
            output.write(text.encodeToByteArray())
            try {
              Os.fsync(it.fileDescriptor)
            } catch (e: ErrnoException) {
              // EINVAL: this provider's file can't be synced; anything else means it isn't stored
              if (e.errno != OsConstants.EINVAL) throw e
            }
          }
        }
      }
    }
  }

  private fun document(folder: Uri): Uri =
    DocumentsContract.buildDocumentUriUsingTree(folder, DocumentsContract.getTreeDocumentId(folder))

  /** Names and URIs. Throws rather than return less than there is: a Backup must not be missed. */
  private fun children(folder: Uri): List<Pair<String, Uri>> {
    val uri = DocumentsContract.buildChildDocumentsUriUsingTree(folder, DocumentsContract.getTreeDocumentId(folder))
    val columns = arrayOf(Document.COLUMN_DISPLAY_NAME, Document.COLUMN_DOCUMENT_ID)
    val cursor = resolver.query(uri, columns, null, null, null) ?: throw IOException("Can't list the folder")
    return cursor.use {
      if (it.extras.getBoolean(DocumentsContract.EXTRA_LOADING) || it.extras.containsKey(DocumentsContract.EXTRA_ERROR)) {
        throw IOException("The folder isn't fully listed")
      }
      buildList {
        while (it.moveToNext()) {
          add(it.getString(0).orEmpty() to DocumentsContract.buildDocumentUriUsingTree(folder, it.getString(1)))
        }
      }
    }
  }

  private fun find(folder: Uri, name: String): Uri? = children(folder).firstOrNull { it.first == name }?.second

  /** A provider may give the file another name, e.g. `name (1).json`; it would never be found again */
  private fun create(folder: Uri, name: String): Uri {
    val created = DocumentsContract.createDocument(resolver, document(folder), "application/json", name)
      ?: throw IOException("Can't create $name")
    if (nameOf(created) == name) return created
    val renamed = runCatching { DocumentsContract.renameDocument(resolver, created, name) }.getOrNull() ?: created
    if (nameOf(renamed) == name) return renamed
    runCatching { DocumentsContract.deleteDocument(resolver, renamed) }
    throw IOException("The folder doesn't take a file called $name")
  }

  private fun nameOf(document: Uri): String? =
    resolver.query(document, arrayOf(Document.COLUMN_DISPLAY_NAME), null, null, null)?.use {
      if (it.moveToFirst()) it.getString(0) else null
    }

  /** The path within the storage where the ID has one, otherwise the folder's name */
  private fun label(folder: Uri): String {
    val path = DocumentsContract.getTreeDocumentId(folder).substringAfter(':')
    if (folder.authority == "com.android.externalstorage.documents" && path.isNotEmpty()) return path
    return runCatching { nameOf(document(folder)) }.getOrNull() ?: path
  }
}
