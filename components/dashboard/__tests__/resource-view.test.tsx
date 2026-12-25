import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ResourceView } from "@/components/dashboard/resource-view";
import { traefikQueries } from "@/hooks/traefik-queries";

const params = vi.hoisted(() => ({ current: new URLSearchParams() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => params.current }));
vi.mock("@/hooks/use-server-scope", () => ({ useServerScope: () => ({ serverId: "b" }) }));

let client: QueryClient;
beforeEach(() => {
  client = new QueryClient();
  params.current = new URLSearchParams();
});

const routers = traefikQueries.routers("b").queryKey;
const fail = (message: string) => {
  const query = client.getQueryCache().build(client, { queryKey: routers });
  query.setState({ status: "error", error: new Error(message), fetchStatus: "idle" });
};
const render = () => renderToStaticMarkup(
  <QueryClientProvider client={client}>
    <ResourceView
      kind="router"
      title="HTTP Routers"
      description="All routers"
      columns={[{ header: "Rule", accessor: (router) => router.rule }]}
    />
  </QueryClientProvider>,
);

describe("resource view", () => {
  it("lists resources with file ones first, then by name", () => {
    client.setQueryData(routers, [
      { name: "z@docker", provider: "docker" },
      { name: "b@file", provider: "file" },
      { name: "a@file", provider: "file", rule: "Host(`a`)" },
    ]);
    const html = render();
    expect(html.indexOf("a@file")).toBeLessThan(html.indexOf("b@file"));
    expect(html.indexOf("b@file")).toBeLessThan(html.indexOf("z@docker"));
    expect(html).toContain("Host(`a`)");
  });

  it("keeps the last rows and says they are old when a refresh fails", () => {
    client.setQueryData(routers, [{ name: "a@file", provider: "file" }]);
    fail("Request timed out");
    const html = render();
    expect(html).toContain("a@file");
    expect(html).toContain("Could not refresh");
    expect(html).toContain("Request timed out");
  });

  it("shows only the error when nothing was ever loaded", () => {
    fail("Agent offline");
    const html = render();
    expect(html).toContain("Agent offline");
    expect(html).not.toContain("No routers found");
  });

  it("does not claim there are none while loading", () => {
    expect(render()).toContain("Loading routers");
    expect(render()).not.toContain("No routers found");
  });

  it("links a resource to the file that defines it, by kind", () => {
    client.setQueryData(routers, [{ name: "app@file", provider: "file" }]);
    client.setQueryData(traefikQueries.resourceMap("b").queryKey, {
      "service:app@file": "services.yaml", "router:app@file": "routers.yaml",
    });
    const html = render();
    expect(html).toContain("/config?file=routers.yaml");
    expect(html).not.toContain("services.yaml");
  });

  it("starts from the search in the link", () => {
    client.setQueryData(routers, [{ name: "app@file" }, { name: "web@file" }]);
    params.current = new URLSearchParams("search=web");
    const html = render();
    expect(html).toContain("web@file");
    expect(html).not.toContain("app@file");
  });
});
