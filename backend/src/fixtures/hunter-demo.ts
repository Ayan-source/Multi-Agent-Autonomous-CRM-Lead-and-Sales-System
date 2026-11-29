// Synthetic provider-shaped fixtures on reserved .test domains.
export const hunterDemoResponses = [
  {
    data: {
      domain: "demo-software.example.test",
      organization: "Demo Software",
      emails: [
        {
          value: " ALEX@DEMO-SOFTWARE.EXAMPLE.TEST ",
          first_name: " Alex ",
          last_name: " Example ",
          position: "Operations Director",
          confidence: 90,
          type: "personal",
          provenance: "found",
          sources: [{
            domain: "demo-software.example.test",
            uri: "https://demo-software.example.test/team",
            extracted_on: "2026-01-01",
            last_seen_on: "2026-01-02",
            still_on_page: true,
          }],
          verification: { status: "unknown", date: null },
        },
        { value: "contact@demo-software.example.test", type: "generic" },
      ],
    },
  },
  {
    data: {
      domain: "demo-services.example.test",
      organization: "Demo Services",
      emails: [{
        value: "sam@demo-services.example.test",
        first_name: "Sam",
        last_name: "Example",
        position: "Sales Manager",
        verification: { status: "unknown", date: null },
      }],
    },
  },
];
