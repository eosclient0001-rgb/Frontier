#!/usr/bin/env bash
# 🧩 Compiles the ten TyrePlumePrototype slang compute entries into SPIR-V for the standalone validation runner
set -euo pipefail

RepositoryRoot="$(cd "$(dirname "$0")/../.." && pwd)"
ShaderRoot="${RepositoryRoot}/Experimental/TyrePlumePrototype/Shaders"
OutputDirectory="${1:-/tmp/tyreplume-spv}"
SlangCompiler="${RepositoryRoot}/ExternalPackages/VulkanCompute/Slang/slangtorch/bin/slangc"

mkdir -p "${OutputDirectory}"

compile_entry() {
    "${SlangCompiler}" "${ShaderRoot}/$1.slang" -I "${ShaderRoot}" \
        -target spirv -profile spirv_1_3 -emit-spirv-directly -fvk-use-entrypoint-name \
        -matrix-layout-row-major -O3 -entry "$2" -stage compute -o "${OutputDirectory}/$3.comp.spv"
    echo "compiled $2"
}

compile_entry PlumeAdvection  AdvectVelocityEntry          PlumeAdvectVelocity
compile_entry PlumeAdvection  AdvectThermoEntry            PlumeAdvectThermo
compile_entry PlumeProjection ComputeCurlEntry             PlumeCurl
compile_entry PlumeProjection ApplyVorticityEntry          PlumeVorticity
compile_entry PlumeProjection ComputeDivergenceEntry       PlumeDivergence
compile_entry PlumeProjection JacobiPressureEntry          PlumePressure
compile_entry PlumeProjection ProjectVelocityEntry         PlumeProject
compile_entry PlumeMacCormack MacCormackForwardEntry       PlumeMacCormackForward
compile_entry PlumeMacCormack MacCormackReverseEntry       PlumeMacCormackReverse
# Compose is the largest entry; -O1 avoids a SwiftShader JIT crash seen at -O3 on this shader
"${SlangCompiler}" "${ShaderRoot}/PlumeMacCormack.slang" -I "${ShaderRoot}"     -target spirv -profile spirv_1_3 -emit-spirv-directly -fvk-use-entrypoint-name     -matrix-layout-row-major -O1 -entry MacCormackComposeEntry -stage compute -o "${OutputDirectory}/PlumeMacCormackCompose.comp.spv"
echo "compiled MacCormackComposeEntry (-O1)"
compile_entry PlumeLightMarch ResolveLightVolumeEntry      PlumeLightVolume
compile_entry PlumeLightMarch MarchPlumeHalfResolutionEntry PlumeMarchHalf
compile_entry PlumeLightMarch StackPlumeFullResolutionEntry PlumeStack

echo "SPIR-V written to ${OutputDirectory}"
