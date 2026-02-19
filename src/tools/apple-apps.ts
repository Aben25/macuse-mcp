import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runJxa, runAppleScript } from "../utils/jxa.js";

export function registerAppleAppTools(server: McpServer) {
  // send_message
  server.tool(
    "send_message",
    "Send an iMessage or SMS via the Messages app. Requires Messages to be set up.",
    {
      to: z.string().describe("Phone number or email address of the recipient"),
      message: z.string().describe("Message text to send"),
    },
    async (args) => {
      const escapedTo = args.to.replace(/"/g, '\\"');
      const escapedMsg = args.message.replace(/"/g, '\\"');

      // AppleScript works more reliably for Messages
      await runAppleScript(`
        tell application "Messages"
          set targetService to 1st account whose service type = iMessage
          set targetBuddy to participant "${escapedTo}" of targetService
          send "${escapedMsg}" to targetBuddy
        end tell
      `);

      return {
        content: [{ type: "text" as const, text: `Message sent to ${args.to}` }],
      };
    }
  );

  // create_note
  server.tool(
    "create_note",
    "Create a new note in the Notes app.",
    {
      title: z.string().describe("Note title"),
      body: z.string().optional().describe("Note body text (supports HTML)"),
      folder: z.string().optional().describe("Notes folder name (default: Notes)"),
    },
    async (args) => {
      const escapedTitle = args.title.replace(/"/g, '\\"');
      const escapedBody = (args.body ?? "").replace(/"/g, '\\"').replace(/\n/g, "\\n");
      const folder = args.folder ?? "Notes";

      await runJxa(`
        const notes = Application("Notes");
        notes.activate();
        const folder = notes.folders.byName("${folder.replace(/"/g, '\\"')}");
        const noteBody = "<h1>${escapedTitle}</h1>${escapedBody ? `<br>${escapedBody}` : ""}";
        const note = notes.Note({ name: "${escapedTitle}", body: noteBody });
        folder.notes.push(note);
        return JSON.stringify({ created: true, title: "${escapedTitle}" });
      `);

      return {
        content: [{ type: "text" as const, text: `Created note: "${args.title}"` }],
      };
    }
  );

  // create_calendar_event
  server.tool(
    "create_calendar_event",
    "Create a new event in Calendar app.",
    {
      title: z.string().describe("Event title"),
      startDate: z.string().describe("Start date/time in ISO 8601 format (e.g., '2024-12-25T10:00:00')"),
      endDate: z.string().describe("End date/time in ISO 8601 format"),
      location: z.string().optional().describe("Event location"),
      notes: z.string().optional().describe("Event notes"),
      calendar: z.string().optional().describe("Calendar name (default: first calendar)"),
    },
    async (args) => {
      const escapedTitle = args.title.replace(/"/g, '\\"');
      const location = args.location ? `, location: "${args.location.replace(/"/g, '\\"')}"` : "";
      const notes = args.notes ? `, description: "${args.notes.replace(/"/g, '\\"')}"` : "";

      await runJxa(`
        const cal = Application("Calendar");
        const startDate = new Date("${args.startDate}");
        const endDate = new Date("${args.endDate}");
        ${args.calendar
          ? `const targetCal = cal.calendars.byName("${args.calendar.replace(/"/g, '\\"')}");`
          : `const targetCal = cal.calendars[0];`
        }
        const event = cal.Event({
          summary: "${escapedTitle}",
          startDate: startDate,
          endDate: endDate${location}${notes}
        });
        targetCal.events.push(event);
        return JSON.stringify({ created: true, title: "${escapedTitle}" });
      `);

      return {
        content: [{ type: "text" as const, text: `Created calendar event: "${args.title}"` }],
      };
    }
  );

  // create_reminder
  server.tool(
    "create_reminder",
    "Create a new reminder in the Reminders app.",
    {
      title: z.string().describe("Reminder title"),
      dueDate: z.string().optional().describe("Due date in ISO 8601 format"),
      notes: z.string().optional().describe("Reminder notes"),
      list: z.string().optional().describe("Reminders list name (default: first list)"),
    },
    async (args) => {
      const escapedTitle = args.title.replace(/"/g, '\\"');
      const dueDate = args.dueDate ? `, dueDate: new Date("${args.dueDate}")` : "";
      const notes = args.notes ? `, body: "${args.notes.replace(/"/g, '\\"')}"` : "";

      await runJxa(`
        const reminders = Application("Reminders");
        ${args.list
          ? `const list = reminders.lists.byName("${args.list.replace(/"/g, '\\"')}");`
          : `const list = reminders.defaultList();`
        }
        const reminder = reminders.Reminder({
          name: "${escapedTitle}"${dueDate}${notes}
        });
        list.reminders.push(reminder);
        return JSON.stringify({ created: true, title: "${escapedTitle}" });
      `);

      return {
        content: [{ type: "text" as const, text: `Created reminder: "${args.title}"` }],
      };
    }
  );

  // read_emails
  server.tool(
    "read_emails",
    "Read recent emails from the Mail app. Returns subject, sender, date, and preview.",
    {
      count: z.coerce.number().optional().describe("Number of emails to read (default: 10, max: 50)"),
      mailbox: z.string().optional().describe("Mailbox name (default: INBOX)"),
      account: z.string().optional().describe("Email account name"),
    },
    async (args) => {
      const count = Math.min(args.count ?? 10, 50);

      const emails = await runJxa<unknown>(`
        const mail = Application("Mail");
        ${args.account
          ? `const account = mail.accounts.byName("${args.account!.replace(/"/g, '\\"')}");
             const mailbox = account.mailboxes.byName("${(args.mailbox ?? "INBOX").replace(/"/g, '\\"')}");`
          : `const mailbox = mail.inbox();`
        }
        const messages = mailbox.messages();
        const result = [];
        const limit = Math.min(${count}, messages.length);
        for (let i = 0; i < limit; i++) {
          const msg = messages[i];
          try {
            result.push({
              subject: msg.subject(),
              sender: msg.sender(),
              dateSent: msg.dateSent().toISOString(),
              dateReceived: msg.dateReceived().toISOString(),
              isRead: msg.readStatus(),
              preview: msg.content().substring(0, 200),
            });
          } catch(e) {}
        }
        return JSON.stringify(result);
      `);

      return {
        content: [{ type: "text" as const, text: JSON.stringify(emails, null, 2) }],
      };
    }
  );
}
