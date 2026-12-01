package edu.mcw.rgdai.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Serves the chatbot's public documents (cited as /docs/&lt;file&gt;) from a folder outside the
 * web application, set with rag.documents-dir, so deploying a new war does not delete them.
 * New files in the folder are served right away and embedded by clinical-trials-rag-load-pipeline
 * on its next run (it finds them through /document-list).
 * Without rag.documents-dir, /docs is served from the deployed application's docs folder.
 */
@Configuration
public class DocumentsConfig implements WebMvcConfigurer {
    private static final Logger LOG = LoggerFactory.getLogger(DocumentsConfig.class);

    private final String documentsDir;

    public DocumentsConfig(@Value("${rag.documents-dir:}") String documentsDir) {
        this.documentsDir = documentsDir.trim();
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        if (documentsDir.isEmpty()) {
            return;
        }
        Path dir = Path.of(documentsDir).toAbsolutePath().normalize();
        if (!Files.isDirectory(dir)) {
            LOG.error("rag.documents-dir is not a folder: {} - /docs will not find any documents", dir);
        } else {
            LOG.info("Serving /docs from {}", dir);
        }
        String location = dir.toUri().toString();
        registry.addResourceHandler("/docs/**").addResourceLocations(location.endsWith("/") ? location : location + "/");
    }
}
