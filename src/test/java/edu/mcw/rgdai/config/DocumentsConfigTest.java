package edu.mcw.rgdai.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.mock.web.MockServletContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class DocumentsConfigTest {

    @TempDir
    static Path folder;

    @Configuration
    @EnableWebMvc
    static class WebConfig {
        @Bean
        DocumentsConfig documentsConfig() {
            return new DocumentsConfig(folder.toString());
        }
    }

    @Test
    void servesDocumentsFromTheConfiguredFolder() throws Exception {
        Files.writeString(folder.resolve("21 CFR 17.1(c).pdf"), "pdf bytes");

        AnnotationConfigWebApplicationContext context = new AnnotationConfigWebApplicationContext();
        context.setServletContext(new MockServletContext());
        context.register(WebConfig.class);
        context.refresh();
        MockMvc mvc = MockMvcBuilders.webAppContextSetup(context).build();

        // Encoded the way browsers request it (cited links use %20, %28, %29)
        mvc.perform(get(URI.create("/docs/21%20CFR%2017.1%28c%29.pdf")))
                .andExpect(status().isOk())
                .andExpect(content().string("pdf bytes"));
        mvc.perform(get("/docs/missing.pdf")).andExpect(status().isNotFound());
        mvc.perform(get("/docs/../secret.txt")).andExpect(status().isNotFound());
    }
}
