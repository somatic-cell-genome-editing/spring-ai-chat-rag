package edu.mcw.rgdai.controller;

import jakarta.servlet.ServletContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;

/**
 * Lists the public documents served under /docs, so clinical-trials-rag-load-pipeline finds new
 * documents without editing its document list. Only file names are returned; the files themselves
 * are already public at /docs/&lt;name&gt;.
 */
@RestController
public class DocumentListController {
    private static final Logger LOG = LoggerFactory.getLogger(DocumentListController.class);

    private final ServletContext servletContext;
    // Folder served as /docs; defaults to the docs folder of the deployed web application
    private final String documentsDir;

    public DocumentListController(ServletContext servletContext,
                                  @Value("${rag.documents-dir:}") String documentsDir) {
        this.servletContext = servletContext;
        this.documentsDir = documentsDir;
    }

    @GetMapping("/document-list")
    public ResponseEntity<List<String>> listDocuments() {
        String dir = documentsDir.isBlank() ? servletContext.getRealPath("/docs") : documentsDir;
        if (dir == null || !Files.isDirectory(Path.of(dir))) {
            LOG.warn("Documents folder not found: {}", dir);
            return ResponseEntity.notFound().build();
        }
        try (Stream<Path> files = Files.list(Path.of(dir))) {
            return ResponseEntity.ok(files
                    .filter(Files::isRegularFile)
                    .map(file -> file.getFileName().toString())
                    .filter(name -> !name.startsWith("."))
                    .sorted()
                    .toList());
        } catch (IOException e) {
            LOG.error("Could not list documents folder: {}", dir, e);
            return ResponseEntity.internalServerError().build();
        }
    }
}
