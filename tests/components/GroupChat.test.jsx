// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import GroupChat from "../../src/components/GroupChat.jsx";

const setup = (onSendMessage = vi.fn(async () => true), messages = []) => {
  render(<GroupChat myUid="me" messages={messages} onSendMessage={onSendMessage} />);
  return { onSendMessage, user: userEvent.setup(), input: screen.getByRole("textbox", { name: "Message au groupe" }) };
};

describe("GroupChat message input", () => {
  it("sends the trimmed text with Enter and clears the field", async () => {
    const { user, input, onSendMessage } = setup();
    await user.type(input, "  On arrive  {Enter}");
    expect(onSendMessage).toHaveBeenCalledWith("On arrive");
    expect(input).toHaveValue("");
  });

  it("cannot send an empty or blank message", async () => {
    const { user, input, onSendMessage } = setup();
    expect(screen.getByRole("button", { name: "Envoyer" })).toBeDisabled();
    await user.type(input, "   {Enter}");
    expect(onSendMessage).not.toHaveBeenCalled();
  });

  it("limits messages to 500 characters, like the server rules", () => {
    const { input } = setup();
    expect(input).toHaveAttribute("maxlength", "500");
  });

  it("gives the text back and explains when sending fails", async () => {
    const { user, input } = setup(vi.fn(async () => false));
    await user.type(input, "Je suis devant la porte{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("Message non envoyé");
    expect(input).toHaveValue("Je suis devant la porte");
  });

  it("sends a quick reply in one tap", async () => {
    const { user, onSendMessage } = setup();
    await user.click(screen.getByRole("button", { name: "Réponses rapides" }));
    await user.click(screen.getByRole("button", { name: /J'arrive/ }));
    expect(onSendMessage).toHaveBeenCalledWith("📍 J'arrive, attendez-moi !");
  });

  it("shows messages from the group", () => {
    setup(undefined, [{ id: "1", uid: "x", name: "Sara", color: "#10B981", text: "Je suis à la porte 4", type: "user" }]);
    expect(screen.getByText("Je suis à la porte 4")).toBeInTheDocument();
  });
});
