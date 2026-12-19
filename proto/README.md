# proto

Put the Star Citizen SDK's `.proto` files here. They are not in this repository because they belong to CIG.

**Reference version:** SDK `sc-5.0.4`, for game release Alpha 5.0.4
([download](https://github.com/cig-oss/starcitizen-sdk/releases/download/sc-5.0.4/starcitizen-sdk-sc-5.0.4.zip)). For another game version, use the matching SDK release from the
[releases page](https://github.com/cig-oss/starcitizen-sdk/releases).

In the extracted SDK they are in `crates/sc-telemetry-proto/proto/`. Copy its `sc` folder here, keeping the
subfolders, so that you get:

```text
proto/
└── sc/game/telemetry/v1/
    ├── api.proto
    └── types.proto
```

See [Connecting to the game](../README.md#connecting-to-the-game) in the main README.

[Italiano](README.it.md)
