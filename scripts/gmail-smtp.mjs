import { emailChanges, projectManager } from "./supabase-setup.mjs";

const authPath = "/config/auth";

function codeEmail(action) {
  return [
    '<div style="font-family:Arial,sans-serif;color:#173b36;max-width:480px">',
    "<h2>RehabMirror</h2>",
    "<p>Enter this code to " + action + " in RehabMirror.</p>",
    '<p style="font-size:30px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>',
    "<p>Keep this code private. If you didn’t request it, you can ignore this email.</p>",
    "</div>",
  ].join("");
}

const templates = {
  mailer_subjects_magic_link: "Your RehabMirror sign-in code",
  mailer_templates_magic_link_content: codeEmail("sign in"),
  mailer_subjects_confirmation: "Confirm your RehabMirror email",
  mailer_templates_confirmation_content: codeEmail("confirm your email"),
};

function differences(config, desired) {
  return Object.fromEntries(Object.entries(desired).filter(([field, value]) => config?.[field] !== value));
}

export async function setupGmail(ref, token, email, appPassword, confirm) {
  const manage = projectManager(ref, token);
  const sender = email.trim().toLowerCase();
  const password = appPassword.replace(/\s/g, "");
  if (!/^[a-z0-9]+(?:\.[a-z0-9]+)*@gmail\.com$/.test(sender)) {
    throw new Error("Use the primary @gmail.com address of the sending account.");
  }
  if (!/^[a-zA-Z0-9]{16}$/.test(password)) {
    throw new Error("Use a 16-character Google App Password generated for RehabMirror.");
  }
  const config = await manage(authPath);
  if (Object.keys(emailChanges(config)).length) {
    throw new Error("Run npm run supabase:setup to enable confirmed email sign-in first.");
  }
  const smtp = {
    smtp_host: "smtp.gmail.com", smtp_port: "587", smtp_user: sender,
    smtp_admin_email: sender, smtp_sender_name: "RehabMirror",
  };
  const desired = { ...templates };
  // The Management API leaves the built-in service's two-email limit in place.
  if (config.rate_limit_email_sent === 2 && !config.smtp_host) desired.rate_limit_email_sent = 30;
  if (!await confirm({ sender, replaceSmtp: Boolean(config.smtp_host), limit: desired.rate_limit_email_sent })) {
    throw new Error("Cancelled before making changes.");
  }

  // Supabase can reject template edits until a custom sender is configured.
  // Always submit the password so rerunning also supports credential rotation.
  await manage(authPath, "PATCH", { ...smtp, smtp_pass: password });
  try {
    const saved = await manage(authPath);
    if (Object.keys(differences(saved, smtp)).length) {
      throw new Error("Could not verify the Gmail sender. Stopped before editing templates.");
    }
    const changes = differences(saved, desired);
    if (Object.keys(changes).length) {
      await manage(authPath, "PATCH", changes);
      const updated = await manage(authPath);
      if (Object.keys(differences(updated, { ...smtp, ...desired })).length) {
        throw new Error("Could not verify the sender, email templates or rate limit.");
      }
    }
  } catch (error) {
    throw new Error("Supabase accepted the SMTP update. Check Auth settings before retrying. " + error.message);
  }
}
