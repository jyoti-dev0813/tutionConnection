import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { HomePage } from "./HomePage";

vi.mock("@/services/api", () => ({
  api: {
    get: vi.fn().mockResolvedValue({ data: { subjects: [] } }),
  },
}));

describe("HomePage", () => {
  it("renders the required hero copy and calls to action", () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <HomePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByRole("heading", { name: "Find the Right Teacher for Your Child." })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Personalised online learning with qualified teachers, flexible schedules and a learning journey designed around every student's needs.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Find a Teacher/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Become a Teacher/i })).toBeInTheDocument();
  });
});
