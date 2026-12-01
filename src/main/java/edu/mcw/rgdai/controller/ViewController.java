package edu.mcw.rgdai.controller;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.util.HtmlUtils;
@Controller
public class ViewController {
    private static final Logger logger = LoggerFactory.getLogger(ViewController.class);

    @Value("${recaptcha.site.key}")
    private String recaptchaSiteKey;

    @GetMapping(value = {"", "/", "/home"})
    public String home() {
        logger.info("Accessing home page");
//        return "redirect:/login";
        return  "redirect:/chat";
    }

    @GetMapping("/login")
    public String login() {
        logger.info("Accessing login page");
        return "login";
    }

    // First question passed in the link (e.g. the platform's "AI Mode" search button), kept in
    // the session so it survives the reCAPTCHA page
    private static final String PENDING_QUESTION = "pending_question";
    private static final int MAX_QUESTION_LENGTH = 1000;

    @GetMapping("/chat")
    public String chat(jakarta.servlet.http.HttpSession session, Model model,
                       @RequestParam(value = "q", required = false) String question) {
        logger.info("Accessing chat page - checking reCAPTCHA verification");
        if (question != null && !question.isBlank()) {
            String trimmed = question.trim();
            session.setAttribute(PENDING_QUESTION,
                    trimmed.length() > MAX_QUESTION_LENGTH ? trimmed.substring(0, MAX_QUESTION_LENGTH) : trimmed);
        }

        // Check if user has been verified by reCAPTCHA
        Boolean isVerified = (Boolean) session.getAttribute("recaptcha_verified");

        if (isVerified != null && isVerified) {
            logger.info("User already verified - showing chat page");
            return showChat(session, model);
        } else {
            logger.info("User not verified - redirecting to verification page");
            // Pass the reCAPTCHA site key to the verification page
            model.addAttribute("recaptchaSiteKey", recaptchaSiteKey);
            return "verify";
        }
    }

    @GetMapping("/chat-verified")
    public String chatVerified(jakarta.servlet.http.HttpSession session, Model model) {
        logger.info("Accessing chat-verified endpoint");

        // This endpoint is only accessed after successful reCAPTCHA verification
        // Check if verification flag is set
        Boolean isVerified = (Boolean) session.getAttribute("recaptcha_verified");

        if (isVerified != null && isVerified) {
            logger.info("User verified - showing chat page");
            return showChat(session, model);
        } else {
            logger.warn("User not verified but trying to access chat-verified - redirecting to verification");
            return "redirect:/chat";
        }
    }

    /**
     * The chat page, asking the pending first question (if any) once.
     */
    private String showChat(jakarta.servlet.http.HttpSession session, Model model) {
        Object question = session.getAttribute(PENDING_QUESTION);
        if (question != null) {
            session.removeAttribute(PENDING_QUESTION);
            model.addAttribute("initialQuestionHtml", HtmlUtils.htmlEscape(question.toString()));
        }
        return "chat-openai";
    }

    @GetMapping("/chat-openai")
    public String chatOpenAi() {
        logger.info("Accessing chat page");
        return "chat-openai";
    }

    @GetMapping("/chat-ollama")
    public String chatOllama() {
        logger.info("Accessing chat page");
        return "chat";
    }

    @GetMapping("/curation")
    public String curation(jakarta.servlet.http.HttpServletRequest request) {
        String serverName = request.getServerName();
        if (serverName.equals("localhost") || serverName.equals("dev.scge.mcw.edu")) {
            logger.info("Accessing curation page");
            return "curation";
        }
        logger.warn("Curation page access denied for server: {}", serverName);
        return "redirect:/chat";
    }

}