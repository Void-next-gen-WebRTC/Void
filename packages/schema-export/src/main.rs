//! Writes the JSON Schemas consumed by `schema-to-ts` (`pnpm gen:types` in
//! apps/desktop) into the directory given as first argument.

use std::path::{Path, PathBuf};
use std::{env, fs, process};

use core_wasm::proto;
use schemars::generate::SchemaSettings;
use schemars::JsonSchema;
use serde_json::{json, Value};
use signaling_server::gateway::models::{ClientMessage, ServerMessage};

fn main() {
    let out_dir = PathBuf::from(env::args().nth(1).unwrap_or_else(|| "schemas".to_string()));
    if let Err(e) = run(&out_dir) {
        eprintln!("schema-export: {e}");
        process::exit(1);
    }
}

fn run(out_dir: &Path) -> Result<(), Box<dyn std::error::Error>> {
    fs::create_dir_all(out_dir)?;
    // Server -> client: describe what serde_json actually emits.
    write(
        out_dir,
        "serverMessage",
        root_schema::<ServerMessage>(SchemaSettings::draft2020_12().for_serialize())?,
    )?;
    // Client -> server: describe what the server accepts.
    write(
        out_dir,
        "clientMessage",
        root_schema::<ClientMessage>(SchemaSettings::draft2020_12().for_deserialize())?,
    )?;
    write(out_dir, "proto", proto_definitions())?;
    Ok(())
}

fn root_schema<T: JsonSchema>(settings: SchemaSettings) -> serde_json::Result<Value> {
    serde_json::to_value(settings.into_generator().root_schema_for::<T>())
}

/// Every protobuf type of core-wasm as a `$defs`-only schema. The deserialize
/// contract makes `Option` fields optional, which matches both directions of
/// the WASM bridge (`serde_wasm_bindgen` emits `undefined` for `None`).
fn proto_definitions() -> Value {
    let mut generator = SchemaSettings::draft2020_12()
        .for_deserialize()
        .into_generator();
    generator.subschema_for::<proto::UserProfile>();
    generator.subschema_for::<proto::UserSummary>();
    generator.subschema_for::<proto::AuthResponse>();
    generator.subschema_for::<proto::PendingRequest>();
    generator.subschema_for::<proto::StatusResponse>();
    generator.subschema_for::<proto::FriendRequestResult>();
    generator.subschema_for::<proto::RemovedResponse>();
    generator.subschema_for::<proto::UserSummaryList>();
    generator.subschema_for::<proto::PendingRequestList>();
    generator.subschema_for::<proto::RegisterBody>();
    generator.subschema_for::<proto::LoginBody>();
    generator.subschema_for::<proto::UpdateProfileBody>();
    generator.subschema_for::<proto::FriendRequestBody>();
    json!({
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "$defs": generator.take_definitions(true),
    })
}

fn write(dir: &Path, name: &str, schema: Value) -> Result<(), Box<dyn std::error::Error>> {
    let path = dir.join(format!("{name}.schema.json"));
    fs::write(&path, serde_json::to_string_pretty(&schema)? + "\n")?;
    println!("wrote {}", path.display());
    Ok(())
}
