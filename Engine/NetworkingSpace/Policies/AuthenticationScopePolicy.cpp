/*============================================================================================================================================
                                                        AUTHENTICATIONSCOPEPOLICY.CPP
============================================================================================================================================*/
// 🧩 Identity consent scope enforcement, portable credential loader, continuance gate, redaction, and platform refusal classifier

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/NetworkingSpace/Policies/AuthenticationScopePolicy.h"

#if defined(FRONTIER_HAS_EMBEDDED_CREDENTIALS) && (FRONTIER_HAS_EMBEDDED_CREDENTIALS != 0)
#include "FrontierEmbeddedCredentials.h"
#endif

#include <algorithm>
#include <array>
#include <cstdlib>
#include <fstream>
#include <system_error>

namespace Frontier::NetworkingSpace
{

namespace
{

[[nodiscard]] bool MatchCaseInsensitivePrefix(std::string_view Text, std::size_t Offset, std::string_view Prefix) noexcept
{
    if (Offset + Prefix.size() > Text.size())
    {
        return false;
    }
    for (std::size_t Index = 0u; Index < Prefix.size(); ++Index)
    {
        char Left  = Text[Offset + Index];
        char Right = Prefix[Index];
        if (Left >= 'A' && Left <= 'Z') Left = static_cast<char>(Left + ('a' - 'A'));
        if (Right >= 'A' && Right <= 'Z') Right = static_cast<char>(Right + ('a' - 'A'));
        if (Left != Right)
        {
            return false;
        }
    }
    return true;
}

[[nodiscard]] bool QueryCaseInsensitiveSubstring(std::string_view Haystack, std::string_view Needle) noexcept
{
    if (Needle.empty() || Needle.size() > Haystack.size())
    {
        return false;
    }
    for (std::size_t Offset = 0u; Offset + Needle.size() <= Haystack.size(); ++Offset)
    {
        if (MatchCaseInsensitivePrefix(Haystack, Offset, Needle))
        {
            return true;
        }
    }
    return false;
}

[[nodiscard]] bool QuerySecretTerminator(char Character) noexcept
{
    return Character == ' ' || Character == '\t' || Character == '\r' || Character == '\n' ||
           Character == ';' || Character == ','  || Character == '"'  || Character == '\'' ||
           Character == ')' || Character == ']'  || Character == '}';
}

[[nodiscard]] bool InterpretLoginMethodToken(std::string_view Token, EpicLoginCredentialMethod& OutMethod) noexcept
{
    if (Token == "persistent" || Token == "auto")
    {
        OutMethod = EpicLoginCredentialMethod::PersistentWithPortalFallback;
        return true;
    }
    if (Token == "portal" || Token == "account_portal")
    {
        OutMethod = EpicLoginCredentialMethod::AccountPortalInteractive;
        return true;
    }
    if (Token == "developer" || Token == "dev_auth")
    {
        OutMethod = EpicLoginCredentialMethod::DeveloperToolEndpoint;
        return true;
    }
    if (Token == "exchangecode" || Token == "exchange_code")
    {
        OutMethod = EpicLoginCredentialMethod::LauncherExchangeCode;
        return true;
    }
    return false;
}

[[nodiscard]] constexpr uint64_t AdvanceSplitMix64(uint64_t& State) noexcept
{
    State += 0x9E3779B97F4A7C15ull;
    uint64_t Mixed = State;
    Mixed = (Mixed ^ (Mixed >> 30u)) * 0xBF58476D1CE4E5B9ull;
    Mixed = (Mixed ^ (Mixed >> 27u)) * 0x94D049BB133111EBull;
    return Mixed ^ (Mixed >> 31u);
}

[[nodiscard]] bool InterpretBooleanToken(std::string_view Token, bool& OutBoolean) noexcept
{
    if (Token == "1" || Token == "true" || Token == "yes" || Token == "on")
    {
        OutBoolean = true;
        return true;
    }
    if (Token == "0" || Token == "false" || Token == "no" || Token == "off")
    {
        OutBoolean = false;
        return true;
    }
    return false;
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                              CONTINUANCE CONSENT OPERATIONS
//------------------------------------------------------------------------------------------------------------------------

void RegisterContinuancePrompt(ContinuanceConsentGate& Gate, uint64_t TokenFingerprint) noexcept
{
    if (TokenFingerprint == 0u)
    {
        Gate.Phase = ContinuanceConsentPhase::Declined;
        return;
    }
    Gate.TokenFingerprint = TokenFingerprint;
    Gate.ElapsedSeconds   = 0.0;
    Gate.Phase            = Gate.ExplicitOptIn
                                ? ContinuanceConsentPhase::Approved
                                : ContinuanceConsentPhase::AwaitingConsent;
}

void AdvanceContinuanceWindow(ContinuanceConsentGate& Gate, double Δt) noexcept
{
    if (Gate.Phase != ContinuanceConsentPhase::AwaitingConsent)
    {
        return;
    }
    if (Δt > 0.0)
    {
        Gate.ElapsedSeconds += Δt;
    }
    if (Gate.ElapsedSeconds >= ContinuanceApprovalTimeoutSeconds)
    {
        Gate.Phase            = ContinuanceConsentPhase::Expired;
        Gate.TokenFingerprint = 0u;
    }
}

bool ApproveContinuanceProfileCreation(ContinuanceConsentGate& Gate, uint64_t TokenFingerprint) noexcept
{
    // 🔴 Reject duplicate approvals, expired windows, cancelled prompts, or mismatched continuance tokens
    if (Gate.Phase != ContinuanceConsentPhase::AwaitingConsent ||
        TokenFingerprint == 0u ||
        Gate.TokenFingerprint != TokenFingerprint ||
        Gate.ElapsedSeconds >= ContinuanceApprovalTimeoutSeconds)
    {
        return false;
    }
    Gate.Phase = ContinuanceConsentPhase::Approved;
    return true;
}

void DeclineContinuanceProfileCreation(ContinuanceConsentGate& Gate) noexcept
{
    Gate.Phase            = ContinuanceConsentPhase::Declined;
    Gate.TokenFingerprint = 0u;
}

void ResetContinuanceGate(ContinuanceConsentGate& Gate) noexcept
{
    const bool PreserveOptIn = Gate.ExplicitOptIn;
    Gate                     = ContinuanceConsentGate{};
    Gate.ExplicitOptIn       = PreserveOptIn;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           CREDENTIAL VALIDATION & REDACTION
//------------------------------------------------------------------------------------------------------------------------

bool VerifyAsciiCredentialToken(std::string_view CandidateCredential) noexcept
{
    // 🔴 EOS permits at most 64 printable non-whitespace ASCII characters for ClientId and ClientSecret
    if (CandidateCredential.empty() || CandidateCredential.size() > MaximumAsciiCredentialCharacters)
    {
        return false;
    }
    return std::all_of(CandidateCredential.begin(), CandidateCredential.end(), [](char Character)
    {
        const auto Unsigned = static_cast<unsigned char>(Character);
        return Unsigned > 32u && Unsigned < 127u;
    });
}

bool VerifyDeveloperEndpointAddress(std::string_view CandidateAddress) noexcept
{
    if (CandidateAddress.size() < 3u || CandidateAddress.size() > 128u)
    {
        return false;
    }
    const std::size_t ColonIndex = CandidateAddress.rfind(':');
    if (ColonIndex == std::string_view::npos || ColonIndex == 0u || ColonIndex + 1u >= CandidateAddress.size())
    {
        return false;
    }
    const std::string_view PortSlice = CandidateAddress.substr(ColonIndex + 1u);
    if (PortSlice.size() > 5u)
    {
        return false;
    }
    uint32_t PortNumber = 0u;
    for (char Character : PortSlice)
    {
        if (Character < '0' || Character > '9')
        {
            return false;
        }
        PortNumber = PortNumber * 10u + static_cast<uint32_t>(Character - '0');
    }
    if (PortNumber == 0u || PortNumber > 65535u)
    {
        return false;
    }
    const std::string_view HostSlice = CandidateAddress.substr(0u, ColonIndex);
    return std::all_of(HostSlice.begin(), HostSlice.end(), [](char Character)
    {
        const auto Unsigned = static_cast<unsigned char>(Character);
        return Unsigned > 32u && Unsigned < 127u;
    });
}

bool VerifyHexStorageKeyFormat(std::string_view CandidateHexKey) noexcept
{
    if (CandidateHexKey.size() != RequiredHexStorageKeyCharacters)
    {
        return false;
    }
    for (char Character : CandidateHexKey)
    {
        const bool Digit = (Character >= '0' && Character <= '9');
        const bool Lower = (Character >= 'a' && Character <= 'f');
        const bool Upper = (Character >= 'A' && Character <= 'F');
        if (!Digit && !Lower && !Upper)
        {
            return false;
        }
    }
    return true;
}

bool VerifyJwtTokenCharacters(std::string_view CandidateJwt) noexcept
{
    if (CandidateJwt.size() < 16u || CandidateJwt.size() > 8192u)
    {
        return false;
    }
    uint32_t SegmentDotCount = 0u;
    for (char Character : CandidateJwt)
    {
        if (Character == '.')
        {
            ++SegmentDotCount;
            continue;
        }
        const bool AlphaNum = (Character >= 'A' && Character <= 'Z') ||
                              (Character >= 'a' && Character <= 'z') ||
                              (Character >= '0' && Character <= '9') ||
                              Character == '-' || Character == '_';
        if (!AlphaNum)
        {
            return false;
        }
    }
    return SegmentDotCount == 2u;
}

std::string RedactCredentialText(std::string_view RawDiagnosticText)
{
    static constexpr std::array<std::string_view, 11u> SensitiveKeyPrefixes = {{
        "token=",
        "id_token=",
        "secret=",
        "client_secret=",
        "dev_auth_credential=",
        "auth_password=",
        "exchange_code=",
        "password=",
        "storage_key=",
        "continuance=",
        "bearer ",
    }};

    std::string Sanitized;
    Sanitized.reserve(RawDiagnosticText.size());

    std::size_t Cursor = 0u;
    while (Cursor < RawDiagnosticText.size())
    {
        // ① Scrub key=secret / Bearer <token> assignments
        bool RedactedKey = false;
        for (std::string_view KeyPrefix : SensitiveKeyPrefixes)
        {
            if (MatchCaseInsensitivePrefix(RawDiagnosticText, Cursor, KeyPrefix))
            {
                Sanitized.append(RawDiagnosticText.substr(Cursor, KeyPrefix.size()));
                Sanitized.append("[REDACTED]");
                Cursor += KeyPrefix.size();
                while (Cursor < RawDiagnosticText.size() && !QuerySecretTerminator(RawDiagnosticText[Cursor]))
                {
                    ++Cursor;
                }
                RedactedKey = true;
                break;
            }
        }
        if (RedactedKey)
        {
            continue;
        }

        // ② Scrub inline URL-safe JWTs starting with "eyJ"
        if (Cursor + 12u < RawDiagnosticText.size() &&
            RawDiagnosticText[Cursor] == 'e' &&
            RawDiagnosticText[Cursor + 1u] == 'y' &&
            RawDiagnosticText[Cursor + 2u] == 'J')
        {
            std::size_t EndCursor = Cursor;
            while (EndCursor < RawDiagnosticText.size() && !QuerySecretTerminator(RawDiagnosticText[EndCursor]))
            {
                ++EndCursor;
            }
            if (VerifyJwtTokenCharacters(RawDiagnosticText.substr(Cursor, EndCursor - Cursor)))
            {
                Sanitized.append("[REDACTED_JWT]");
                Cursor = EndCursor;
                continue;
            }
        }

        Sanitized.push_back(RawDiagnosticText[Cursor]);
        ++Cursor;
    }

    return Sanitized;
}

void ZeroSensitiveBytes(std::span<char> SensitiveBuffer) noexcept
{
    volatile char* VolatileCursor = SensitiveBuffer.data();
    for (std::size_t Index = 0u; Index < SensitiveBuffer.size(); ++Index)
    {
        VolatileCursor[Index] = '\0';
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      PORTABLE CREDENTIAL PARSING & ENVIRONMENT OVERLAY
//------------------------------------------------------------------------------------------------------------------------

void ResetPortableCredentialSpecification(PortableCredentialSpecification& Specification) noexcept
{
    for (std::string* SecretField : {
        &Specification.ClientSecret,
        &Specification.EncryptionHexKey,
        &Specification.DeveloperCredentialName,
        &Specification.LauncherExchangeCode
    })
    {
        if (!SecretField->empty())
        {
            ZeroSensitiveBytes(std::span<char>(SecretField->data(), SecretField->size()));
            SecretField->clear();
        }
    }
    Specification = PortableCredentialSpecification{};
}

bool InterpretPortableCredentialText(
    std::string_view                 RawFileText,
    PortableCredentialSpecification& OutSpecification,
    std::string&                     OutRedactedDiagnostic)
{
    ResetPortableCredentialSpecification(OutSpecification);
    if (RawFileText.empty() || RawFileText.size() > MaximumPortableCredentialBytes)
    {
        OutRedactedDiagnostic = "credential_file=rejected_size_bounds";
        return false;
    }

    PortableCredentialSpecification Candidate{};
    uint32_t                        ObservedMask = 0u;
    std::string_view                Remaining    = RawFileText;

    while (!Remaining.empty())
    {
        const std::size_t NewlinePos = Remaining.find('\n');
        std::string_view  Line       = Remaining.substr(0u, NewlinePos);
        Remaining = (NewlinePos == std::string_view::npos) ? std::string_view{} : Remaining.substr(NewlinePos + 1u);

        if (!Line.empty() && Line.back() == '\r')
        {
            Line.remove_suffix(1u);
        }
        if (Line.empty() || Line.front() == '#' || Line.front() == ';')
        {
            continue;
        }
        // Ignore optional INI section headers such as [EOS] or [Credentials]
        if (Line.front() == '[' && Line.back() == ']')
        {
            continue;
        }

        const std::size_t EqualsPos = Line.find('=');
        if (EqualsPos == std::string_view::npos)
        {
            ResetPortableCredentialSpecification(Candidate);
            OutRedactedDiagnostic = "credential_file=malformed_line_missing_separator";
            return false;
        }

        const std::string_view KeyName  = Line.substr(0u, EqualsPos);
        const std::string_view RawField = Line.substr(EqualsPos + 1u);
        uint32_t               FieldBit = 0u;
        bool                   FieldOk  = true;

        if (KeyName == "version")
        {
            FieldBit = static_cast<uint32_t>(PortableCredentialFieldMask::EnableSchemaVersion);
            FieldOk  = (RawField == "1");
        }
        else if (KeyName == "product_id")
        {
            FieldBit                    = static_cast<uint32_t>(PortableCredentialFieldMask::EnableProductIdentifier);
            FieldOk                     = VerifyAsciiCredentialToken(RawField);
            Candidate.ProductIdentifier = std::string(RawField);
        }
        else if (KeyName == "sandbox_id")
        {
            FieldBit                    = static_cast<uint32_t>(PortableCredentialFieldMask::EnableSandboxIdentifier);
            FieldOk                     = VerifyAsciiCredentialToken(RawField);
            Candidate.SandboxIdentifier = std::string(RawField);
        }
        else if (KeyName == "deployment_id")
        {
            FieldBit                       = static_cast<uint32_t>(PortableCredentialFieldMask::EnableDeploymentIdentifier);
            FieldOk                        = VerifyAsciiCredentialToken(RawField);
            Candidate.DeploymentIdentifier = std::string(RawField);
        }
        else if (KeyName == "client_id")
        {
            FieldBit                   = static_cast<uint32_t>(PortableCredentialFieldMask::EnableClientIdentifier);
            FieldOk                    = VerifyAsciiCredentialToken(RawField);
            Candidate.ClientIdentifier = std::string(RawField);
        }
        else if (KeyName == "client_secret")
        {
            FieldBit               = static_cast<uint32_t>(PortableCredentialFieldMask::EnableClientSecret);
            FieldOk                = VerifyAsciiCredentialToken(RawField);
            Candidate.ClientSecret = std::string(RawField);
        }
        else if (KeyName == "storage_key")
        {
            FieldBit                   = static_cast<uint32_t>(PortableCredentialFieldMask::EnableEncryptionHexKey);
            FieldOk                    = VerifyHexStorageKeyFormat(RawField);
            Candidate.EncryptionHexKey = std::string(RawField);
        }
        else if (KeyName == "photon_app_id")
        {
            FieldBit                              = static_cast<uint32_t>(PortableCredentialFieldMask::EnablePhotonApplicationId);
            FieldOk                               = VerifyAsciiCredentialToken(RawField);
            Candidate.PhotonApplicationIdentifier = std::string(RawField);
        }
        else if (KeyName == "dev_auth_host")
        {
            FieldBit                    = static_cast<uint32_t>(PortableCredentialFieldMask::EnableDeveloperToolHost);
            FieldOk                     = VerifyDeveloperEndpointAddress(RawField);
            Candidate.DeveloperToolHost = std::string(RawField);
        }
        else if (KeyName == "dev_auth_credential")
        {
            FieldBit                          = static_cast<uint32_t>(PortableCredentialFieldMask::EnableDeveloperCredential);
            FieldOk                           = VerifyAsciiCredentialToken(RawField);
            Candidate.DeveloperCredentialName = std::string(RawField);
        }
        else if (KeyName == "login_method")
        {
            FieldBit = static_cast<uint32_t>(PortableCredentialFieldMask::EnableLoginMethod);
            FieldOk  = InterpretLoginMethodToken(RawField, Candidate.LoginMethod);
        }
        else if (KeyName == "explicit_profile_consent")
        {
            FieldBit = static_cast<uint32_t>(PortableCredentialFieldMask::EnableExplicitConsentOptIn);
            FieldOk  = InterpretBooleanToken(RawField, Candidate.ExplicitCreationOptIn);
        }
        else
        {
            ResetPortableCredentialSpecification(Candidate);
            OutRedactedDiagnostic = "credential_file=rejected_unrecognized_key";
            return false;
        }

        if (!FieldOk || (ObservedMask & FieldBit) != 0u)
        {
            ResetPortableCredentialSpecification(Candidate);
            OutRedactedDiagnostic = (ObservedMask & FieldBit) != 0u
                ? "credential_file=rejected_duplicate_key"
                : "credential_file=rejected_invalid_field_format";
            return false;
        }
        ObservedMask |= FieldBit;
    }

    constexpr uint32_t MandatoryFileMask =
        static_cast<uint32_t>(PortableCredentialFieldMask::EnableSchemaVersion) |
        static_cast<uint32_t>(PortableCredentialFieldMask::EnableClientIdentifier) |
        static_cast<uint32_t>(PortableCredentialFieldMask::EnableClientSecret);

    if ((ObservedMask & MandatoryFileMask) != MandatoryFileMask)
    {
        ResetPortableCredentialSpecification(Candidate);
        OutRedactedDiagnostic = "credential_file=rejected_missing_mandatory_fields";
        return false;
    }

    if (Candidate.LoginMethod == EpicLoginCredentialMethod::DeveloperToolEndpoint &&
        Candidate.DeveloperCredentialName.empty())
    {
        ResetPortableCredentialSpecification(Candidate);
        OutRedactedDiagnostic = "credential_file=rejected_developer_login_missing_credential_name";
        return false;
    }

    Candidate.PopulatedFieldMask = ObservedMask;
    OutSpecification             = std::move(Candidate);
    OutRedactedDiagnostic        = "credential_file=verified; secrets=redacted";
    return true;
}

bool ResolvePortableCredentialFile(
    const std::filesystem::path&     SearchRootDirectory,
    PortableCredentialSpecification& OutSpecification,
    std::string&                     OutRedactedDiagnostic)
{
    ResetPortableCredentialSpecification(OutSpecification);
    const std::filesystem::path BaseDirectory = SearchRootDirectory.empty()
        ? std::filesystem::current_path()
        : SearchRootDirectory;
    const std::filesystem::path EnclosingDirectory   = BaseDirectory.parent_path();
    const std::filesystem::path GrandparentDirectory = EnclosingDirectory.parent_path();

    const std::array<std::filesystem::path, 6u> CandidatePaths = {{
        BaseDirectory        / "Frontier.local.ini",
        EnclosingDirectory   / "Frontier.local.ini",
        GrandparentDirectory / "Frontier.local.ini",
        BaseDirectory        / "Charge.local.ini",
        EnclosingDirectory   / "Charge.local.ini",
        GrandparentDirectory / "Charge.local.ini",
    }};

    for (const std::filesystem::path& FilePath : CandidatePaths)
    {
        if (FilePath.empty())
        {
            continue;
        }
        std::error_code FsError;
        if (!std::filesystem::is_regular_file(FilePath, FsError) || FsError)
        {
            continue;
        }
        const std::uintmax_t ByteCount = std::filesystem::file_size(FilePath, FsError);
        if (FsError || ByteCount == 0u || ByteCount > MaximumPortableCredentialBytes)
        {
            OutRedactedDiagnostic = "credential_file=rejected_size_bounds";
            return false;
        }

        std::ifstream InputStream(FilePath, std::ios::binary);
        std::string   RawContents(static_cast<std::size_t>(ByteCount), '\0');
        InputStream.read(RawContents.data(), static_cast<std::streamsize>(RawContents.size()));
        const bool ReadComplete = InputStream.good() || InputStream.eof();
        const bool ParsedOk     = ReadComplete &&
            InterpretPortableCredentialText(RawContents, OutSpecification, OutRedactedDiagnostic);

        if (!RawContents.empty())
        {
            ZeroSensitiveBytes(std::span<char>(RawContents.data(), RawContents.size()));
            RawContents.clear();
        }
        return ParsedOk;
    }

    OutRedactedDiagnostic = "credential_file=absent";
    return false;
}

bool ResolveEnvironmentCredentials(
    PortableCredentialSpecification& InOutSpecification,
    std::string&                     OutRedactedDiagnostic)
{
    auto ReadAsciiEnv = [&](const char* VariableName, std::string& TargetField, PortableCredentialFieldMask MaskBit) -> bool
    {
        const char* RawEnv = std::getenv(VariableName);
        if (RawEnv == nullptr || RawEnv[0] == '\0')
        {
            return true;
        }
        const std::string_view Slice(RawEnv);
        if (!VerifyAsciiCredentialToken(Slice))
        {
            return false;
        }
        if (!TargetField.empty())
        {
            ZeroSensitiveBytes(std::span<char>(TargetField.data(), TargetField.size()));
        }
        TargetField.assign(Slice.data(), Slice.size());
        InOutSpecification.PopulatedFieldMask |= static_cast<uint32_t>(MaskBit);
        return true;
    };

    if (!ReadAsciiEnv("FRONTIER_EOS_PRODUCT_ID",     InOutSpecification.ProductIdentifier,           PortableCredentialFieldMask::EnableProductIdentifier)    ||
        !ReadAsciiEnv("FRONTIER_EOS_SANDBOX_ID",     InOutSpecification.SandboxIdentifier,           PortableCredentialFieldMask::EnableSandboxIdentifier)    ||
        !ReadAsciiEnv("FRONTIER_EOS_DEPLOYMENT_ID",  InOutSpecification.DeploymentIdentifier,        PortableCredentialFieldMask::EnableDeploymentIdentifier) ||
        !ReadAsciiEnv("FRONTIER_EOS_CLIENT_ID",      InOutSpecification.ClientIdentifier,            PortableCredentialFieldMask::EnableClientIdentifier)     ||
        !ReadAsciiEnv("EOS_CLIENT_SECRET",           InOutSpecification.ClientSecret,                PortableCredentialFieldMask::EnableClientSecret)         ||
        !ReadAsciiEnv("FRONTIER_EOS_CLIENT_SECRET",  InOutSpecification.ClientSecret,                PortableCredentialFieldMask::EnableClientSecret)         ||
        !ReadAsciiEnv("FRONTIER_EOS_DEV_CREDENTIAL", InOutSpecification.DeveloperCredentialName,     PortableCredentialFieldMask::EnableDeveloperCredential)  ||
        !ReadAsciiEnv("PHOTON_APP_ID",               InOutSpecification.PhotonApplicationIdentifier, PortableCredentialFieldMask::EnablePhotonApplicationId)  ||
        !ReadAsciiEnv("FRONTIER_PHOTON_APP_ID",      InOutSpecification.PhotonApplicationIdentifier, PortableCredentialFieldMask::EnablePhotonApplicationId))
    {
        ResetPortableCredentialSpecification(InOutSpecification);
        OutRedactedDiagnostic = "environment_credentials=rejected_invalid_ascii_bounds";
        return false;
    }

    const char* PrimaryHexEnv  = std::getenv("FRONTIER_EOS_STORAGE_KEY");
    const char* FallbackHexEnv = std::getenv("EOS_ENCRYPTION_KEY");
    if (const char* HexEnv = (PrimaryHexEnv != nullptr && PrimaryHexEnv[0] != '\0') ? PrimaryHexEnv : FallbackHexEnv;
        HexEnv != nullptr && HexEnv[0] != '\0')
    {
        const std::string_view HexSlice(HexEnv);
        if (!VerifyHexStorageKeyFormat(HexSlice))
        {
            ResetPortableCredentialSpecification(InOutSpecification);
            OutRedactedDiagnostic = "environment_credentials=rejected_invalid_storage_key";
            return false;
        }
        if (!InOutSpecification.EncryptionHexKey.empty())
        {
            ZeroSensitiveBytes(std::span<char>(InOutSpecification.EncryptionHexKey.data(), InOutSpecification.EncryptionHexKey.size()));
        }
        InOutSpecification.EncryptionHexKey.assign(HexSlice.data(), HexSlice.size());
        InOutSpecification.PopulatedFieldMask |= static_cast<uint32_t>(PortableCredentialFieldMask::EnableEncryptionHexKey);
    }

    if (const char* HostEnv = std::getenv("FRONTIER_EOS_DEV_HOST"); HostEnv != nullptr && HostEnv[0] != '\0')
    {
        const std::string_view HostSlice(HostEnv);
        if (!VerifyDeveloperEndpointAddress(HostSlice))
        {
            ResetPortableCredentialSpecification(InOutSpecification);
            OutRedactedDiagnostic = "environment_credentials=rejected_invalid_dev_host";
            return false;
        }
        InOutSpecification.DeveloperToolHost.assign(HostSlice.data(), HostSlice.size());
        InOutSpecification.PopulatedFieldMask |= static_cast<uint32_t>(PortableCredentialFieldMask::EnableDeveloperToolHost);
    }

    if (const char* MethodEnv = std::getenv("FRONTIER_EOS_LOGIN_METHOD"); MethodEnv != nullptr && MethodEnv[0] != '\0')
    {
        if (!InterpretLoginMethodToken(MethodEnv, InOutSpecification.LoginMethod))
        {
            ResetPortableCredentialSpecification(InOutSpecification);
            OutRedactedDiagnostic = "environment_credentials=rejected_invalid_login_method";
            return false;
        }
        InOutSpecification.PopulatedFieldMask |= static_cast<uint32_t>(PortableCredentialFieldMask::EnableLoginMethod);
    }

    OutRedactedDiagnostic = "environment_credentials=verified";
    return true;
}

std::vector<uint8_t> EncodeObfuscatedCredentialBytes(
    std::string_view PlaintextSecret,
    uint64_t         ObfuscationSeed)
{
    std::vector<uint8_t> Masked(PlaintextSecret.size(), 0u);
    uint64_t             StreamState = ObfuscationSeed ^ 0xA5A55A5AF0F00F0Full;
    for (std::size_t Index = 0u; Index < PlaintextSecret.size(); ++Index)
    {
        const uint8_t PadByte = static_cast<uint8_t>((AdvanceSplitMix64(StreamState) >> ((Index & 7u) * 8u)) & 0xFFu);
        Masked[Index]         = static_cast<uint8_t>(static_cast<uint8_t>(PlaintextSecret[Index]) ^ PadByte);
    }
    return Masked;
}

std::string DecodeObfuscatedCredentialBytes(
    std::span<const uint8_t> MaskedBytes,
    uint64_t                 ObfuscationSeed)
{
    std::string Decoded(MaskedBytes.size(), '\0');
    uint64_t    StreamState = ObfuscationSeed ^ 0xA5A55A5AF0F00F0Full;
    for (std::size_t Index = 0u; Index < MaskedBytes.size(); ++Index)
    {
        const uint8_t PadByte = static_cast<uint8_t>((AdvanceSplitMix64(StreamState) >> ((Index & 7u) * 8u)) & 0xFFu);
        Decoded[Index]        = static_cast<char>(MaskedBytes[Index] ^ PadByte);
    }
    return Decoded;
}

bool ResolveEmbeddedShippingCredentials(
    [[maybe_unused]] PortableCredentialSpecification& InOutSpecification,
    std::string&                                      OutRedactedDiagnostic)
{
#if defined(FRONTIER_HAS_EMBEDDED_CREDENTIALS) && (FRONTIER_HAS_EMBEDDED_CREDENTIALS != 0)
    if (InOutSpecification.ClientSecret.empty() && !EmbeddedCredentials::MaskedClientSecret.empty())
    {
        std::string UnmaskedSecret = DecodeObfuscatedCredentialBytes(
            EmbeddedCredentials::MaskedClientSecret,
            EmbeddedCredentials::ClientSecretSeed);
        const bool SecretValid = VerifyAsciiCredentialToken(UnmaskedSecret);
        if (SecretValid)
        {
            InOutSpecification.ClientSecret = UnmaskedSecret;
            InOutSpecification.PopulatedFieldMask |= static_cast<uint32_t>(PortableCredentialFieldMask::EnableClientSecret);
        }
        ZeroSensitiveBytes(std::span<char>(UnmaskedSecret.data(), UnmaskedSecret.size()));
        if (!SecretValid)
        {
            ResetPortableCredentialSpecification(InOutSpecification);
            OutRedactedDiagnostic = "embedded_credentials=rejected_invalid_client_secret";
            return false;
        }
    }
    if (InOutSpecification.EncryptionHexKey.empty() && !EmbeddedCredentials::MaskedStorageKey.empty())
    {
        std::string UnmaskedKey = DecodeObfuscatedCredentialBytes(
            EmbeddedCredentials::MaskedStorageKey,
            EmbeddedCredentials::StorageKeySeed);
        const bool KeyValid = VerifyHexStorageKeyFormat(UnmaskedKey);
        if (KeyValid)
        {
            InOutSpecification.EncryptionHexKey = UnmaskedKey;
            InOutSpecification.PopulatedFieldMask |= static_cast<uint32_t>(PortableCredentialFieldMask::EnableEncryptionHexKey);
        }
        ZeroSensitiveBytes(std::span<char>(UnmaskedKey.data(), UnmaskedKey.size()));
        if (!KeyValid)
        {
            ResetPortableCredentialSpecification(InOutSpecification);
            OutRedactedDiagnostic = "embedded_credentials=rejected_invalid_storage_key";
            return false;
        }
    }
    OutRedactedDiagnostic = "embedded_credentials=verified";
    return true;
#else
    OutRedactedDiagnostic = "embedded_credentials=absent";
    return true;
#endif
}

bool ExtractStoreLauncherExchangeCode(
    std::span<const std::string_view> CommandLineArguments,
    std::string&                      OutExchangeCode)
{
    if (!OutExchangeCode.empty())
    {
        ZeroSensitiveBytes(std::span<char>(OutExchangeCode.data(), OutExchangeCode.size()));
        OutExchangeCode.clear();
    }

    bool             ExchangeTypeConfirmed = false;
    std::string_view CandidateToken        {};
    for (std::string_view RawArgument : CommandLineArguments)
    {
        if (RawArgument.empty())
        {
            continue;
        }
        const std::size_t Offset = (RawArgument.size() >= 2u && RawArgument[0] == '-' && RawArgument[1] == '-')
                                       ? 2u
                                       : ((RawArgument[0] == '-') ? 1u : 0u);
        if (MatchCaseInsensitivePrefix(RawArgument, Offset, "auth_type="))
        {
            const std::string_view TypeValue = RawArgument.substr(Offset + 10u);
            if (MatchCaseInsensitivePrefix(TypeValue, 0u, "exchangecode") && TypeValue.size() == 12u)
            {
                ExchangeTypeConfirmed = true;
            }
        }
        else if (MatchCaseInsensitivePrefix(RawArgument, Offset, "auth_password="))
        {
            CandidateToken = RawArgument.substr(Offset + 14u);
        }
    }

    if (!ExchangeTypeConfirmed || CandidateToken.empty() || CandidateToken.size() > 512u)
    {
        return false;
    }
    for (char Character : CandidateToken)
    {
        const auto Byte = static_cast<unsigned char>(Character);
        if (Byte <= 0x20u || Byte >= 0x7Fu)
        {
            return false;
        }
    }
    OutExchangeCode.assign(CandidateToken.data(), CandidateToken.size());
    return true;
}

bool ExtractUnifiedLauncherSessionArgs(
    std::span<const std::string_view> CommandLineArguments,
    UnifiedLauncherSessionArgs&       OutSessionArgs)
{
    WipeUnifiedLauncherSessionArgs(OutSessionArgs);
    (void)ExtractStoreLauncherExchangeCode(CommandLineArguments, OutSessionArgs.EpicExchangeCode);

    bool AnyFieldFound = !OutSessionArgs.EpicExchangeCode.empty();
    for (std::string_view RawArgument : CommandLineArguments)
    {
        if (RawArgument.empty())
        {
            continue;
        }
        const std::size_t Offset = (RawArgument.size() >= 2u && RawArgument[0] == '-' && RawArgument[1] == '-')
                                       ? 2u
                                       : ((RawArgument[0] == '-') ? 1u : 0u);
        auto ExtractSuffix = [&](std::string_view Prefix, std::string& Target, std::size_t MaxLen) -> bool
        {
            if (!MatchCaseInsensitivePrefix(RawArgument, Offset, Prefix))
            {
                return false;
            }
            const std::string_view Value = RawArgument.substr(Offset + Prefix.size());
            if (!Value.empty() && Value.size() <= MaxLen)
            {
                Target.assign(Value);
                AnyFieldFound = true;
            }
            return true;
        };

        (void)(ExtractSuffix("frontier_xsolla_jwt=",        OutSessionArgs.XsollaJwtToken,     4096u) ||
               ExtractSuffix("frontier_xsolla_uid=",        OutSessionArgs.XsollaUserId,       128u)  ||
               ExtractSuffix("frontier_canonical_account=", OutSessionArgs.CanonicalAccountId, 128u)  ||
               ExtractSuffix("frontier_display_name=",      OutSessionArgs.DisplayName,        64u)   ||
               ExtractSuffix("frontier_cloud_gateway=",     OutSessionArgs.CloudGatewayUrl,    256u)  ||
               ExtractSuffix("frontier_game_id=",           OutSessionArgs.GameIdentifier,     64u)   ||
               ExtractSuffix("frontier_profile_path=",      OutSessionArgs.UserProfilePath,    512u)  ||
               ExtractSuffix("frontier_handoff_file=",      OutSessionArgs.HandoffFilePath,    512u));
    }

    // Also inspect launcher handoff file (key=value lines) if provided
    if (!OutSessionArgs.HandoffFilePath.empty())
    {
        std::ifstream HandoffStream(OutSessionArgs.HandoffFilePath);
        if (HandoffStream.is_open())
        {
            std::string Line;
            while (std::getline(HandoffStream, Line))
            {
                std::string_view Trimmed(Line);
                while (!Trimmed.empty() && (Trimmed.front() == ' ' || Trimmed.front() == '\t' || Trimmed.front() == '\r'))
                {
                    Trimmed.remove_prefix(1u);
                }
                while (!Trimmed.empty() && (Trimmed.back() == ' ' || Trimmed.back() == '\t' || Trimmed.back() == '\r'))
                {
                    Trimmed.remove_suffix(1u);
                }
                if (Trimmed.empty() || Trimmed.front() == '#')
                {
                    continue;
                }
                const std::size_t Eq = Trimmed.find('=');
                if (Eq == std::string_view::npos)
                {
                    continue;
                }
                const std::string_view Key = Trimmed.substr(0u, Eq);
                const std::string_view Val = Trimmed.substr(Eq + 1u);
                if (Val.empty())
                {
                    continue;
                }
                if (Key == "xsolla_jwt" && OutSessionArgs.XsollaJwtToken.empty())                 { OutSessionArgs.XsollaJwtToken.assign(Val); AnyFieldFound = true; }
                else if (Key == "xsolla_uid" && OutSessionArgs.XsollaUserId.empty())              { OutSessionArgs.XsollaUserId.assign(Val); AnyFieldFound = true; }
                else if (Key == "canonical_account" && OutSessionArgs.CanonicalAccountId.empty()) { OutSessionArgs.CanonicalAccountId.assign(Val); AnyFieldFound = true; }
                else if (Key == "display_name" && OutSessionArgs.DisplayName.empty())             { OutSessionArgs.DisplayName.assign(Val); AnyFieldFound = true; }
                else if (Key == "cloud_gateway" && OutSessionArgs.CloudGatewayUrl.empty())        { OutSessionArgs.CloudGatewayUrl.assign(Val); AnyFieldFound = true; }
                else if (Key == "epic_exchange_code" && OutSessionArgs.EpicExchangeCode.empty())  { OutSessionArgs.EpicExchangeCode.assign(Val); AnyFieldFound = true; }
            }
        }
    }
    return AnyFieldFound;
}

void WipeUnifiedLauncherSessionArgs(UnifiedLauncherSessionArgs& SessionArgs) noexcept
{
    for (std::string* Secret : { &SessionArgs.EpicExchangeCode, &SessionArgs.XsollaJwtToken })
    {
        if (!Secret->empty())
        {
            ZeroSensitiveBytes(std::span<char>(Secret->data(), Secret->size()));
            Secret->clear();
        }
    }
    SessionArgs.XsollaUserId.clear();
    SessionArgs.CanonicalAccountId.clear();
    SessionArgs.DisplayName.clear();
    SessionArgs.CloudGatewayUrl.clear();
    SessionArgs.GameIdentifier = "autospace";
    SessionArgs.UserProfilePath.clear();
    SessionArgs.HandoffFilePath.clear();
}

bool QueryPremiumMultiplayerEnvironmentEnabled() noexcept
{
    const char* RawValue = std::getenv("FRONTIER_PREMIUM_MULTIPLAYER");
    if (RawValue == nullptr || RawValue[0] == '\0')
    {
        return false;
    }
    bool ParsedFlag = false;
    return InterpretBooleanToken(RawValue, ParsedFlag) && ParsedFlag;
}

bool QueryAutoStartEpicLoginEnvironmentEnabled() noexcept
{
    const char* RawValue = std::getenv("FRONTIER_EOS_AUTO_LOGIN");
    if (RawValue == nullptr || RawValue[0] == '\0')
    {
        return false;
    }
    bool ParsedFlag = false;
    return InterpretBooleanToken(RawValue, ParsedFlag) && ParsedFlag;
}

//------------------------------------------------------------------------------------------------------------------------
//                                      REDACTED PLATFORM DIAGNOSTIC CLASSIFICATION
//------------------------------------------------------------------------------------------------------------------------

uint32_t ClassifyPlatformDiagnosticMessage(std::string_view RawSdkMessage) noexcept
{
    // 💡 Classify SDK warnings into fixed enum bits without copying any token, path, or raw text
    uint32_t Mask = static_cast<uint32_t>(PlatformRefusalDiagnosticMask::None);
    if (QueryCaseInsensitiveSubstring(RawSdkMessage, "clientid") ||
        QueryCaseInsensitiveSubstring(RawSdkMessage, "clientsecret") ||
        QueryCaseInsensitiveSubstring(RawSdkMessage, "client credentials"))
    {
        Mask |= static_cast<uint32_t>(PlatformRefusalDiagnosticMask::EnableClientCredentialCategory);
    }
    if (QueryCaseInsensitiveSubstring(RawSdkMessage, "productid") ||
        QueryCaseInsensitiveSubstring(RawSdkMessage, "sandboxid") ||
        QueryCaseInsensitiveSubstring(RawSdkMessage, "deploymentid"))
    {
        Mask |= static_cast<uint32_t>(PlatformRefusalDiagnosticMask::EnableProductDeploymentIds);
    }
    if (QueryCaseInsensitiveSubstring(RawSdkMessage, "encryptionkey") ||
        QueryCaseInsensitiveSubstring(RawSdkMessage, "cachedirectory") ||
        QueryCaseInsensitiveSubstring(RawSdkMessage, "cache directory"))
    {
        Mask |= static_cast<uint32_t>(PlatformRefusalDiagnosticMask::EnableStorageDirectoryCipher);
    }
    if (QueryCaseInsensitiveSubstring(RawSdkMessage, "overlay") ||
        QueryCaseInsensitiveSubstring(RawSdkMessage, "bootstrapper") ||
        QueryCaseInsensitiveSubstring(RawSdkMessage, "crossplay"))
    {
        Mask |= static_cast<uint32_t>(PlatformRefusalDiagnosticMask::EnableOverlayBootstrapper);
    }
    if (QueryCaseInsensitiveSubstring(RawSdkMessage, "certificate") ||
        QueryCaseInsensitiveSubstring(RawSdkMessage, "ssl") ||
        QueryCaseInsensitiveSubstring(RawSdkMessage, "tls") ||
        QueryCaseInsensitiveSubstring(RawSdkMessage, "curl"))
    {
        Mask |= static_cast<uint32_t>(PlatformRefusalDiagnosticMask::EnableNetworkTransportTls);
    }
    return Mask;
}

std::string FormatPlatformRefusalDiagnostic(uint32_t DiagnosticMask)
{
    if (DiagnosticMask == 0u)
    {
        return "eos=platform_create_failed; category=unclassified_sdk_refusal";
    }
    std::string Summary = "eos=platform_create_failed; category=";
    bool        Appended = false;
    auto AppendCategory = [&](PlatformRefusalDiagnosticMask Bit, std::string_view Label)
    {
        if ((DiagnosticMask & static_cast<uint32_t>(Bit)) == 0u)
        {
            return;
        }
        if (Appended)
        {
            Summary.push_back('|');
        }
        Summary.append(Label);
        Appended = true;
    };

    AppendCategory(PlatformRefusalDiagnosticMask::EnableClientCredentialCategory, "client_credentials");
    AppendCategory(PlatformRefusalDiagnosticMask::EnableProductDeploymentIds,     "product_or_deployment_ids");
    AppendCategory(PlatformRefusalDiagnosticMask::EnableStorageDirectoryCipher,   "encryption_or_storage_directory");
    AppendCategory(PlatformRefusalDiagnosticMask::EnableOverlayBootstrapper,      "overlay_or_bootstrapper");
    AppendCategory(PlatformRefusalDiagnosticMask::EnableNetworkTransportTls,      "network_or_tls");
    return Summary;
}

SessionRegistrationOutcome EvaluateSessionRegistrationPolicy(
    int32_t BackendResultCode,
    int32_t SuccessResultCode,
    int32_t ClientPolicyMissingResultCode)
{
    SessionRegistrationOutcome Outcome{};
    if (BackendResultCode == SuccessResultCode)
    {
        Outcome.Resolution       = SessionRegistrationResolution::FullBackendRegistration;
        Outcome.UnregisteredMode = false;
        Outcome.DiagnosticNote   = "session_registration=verified";
        return Outcome;
    }

    if (BackendResultCode == ClientPolicyMissingResultCode)
    {
        Outcome.Resolution       = SessionRegistrationResolution::LifecycleOnlyClientPolicySkip;
        Outcome.UnregisteredMode = true;
        Outcome.DiagnosticNote   = "session_registration=client_policy_restricted; continuing in lifecycle-only session mode";
        return Outcome;
    }

    Outcome.Resolution       = SessionRegistrationResolution::TerminalBackendFailure;
    Outcome.UnregisteredMode = false;
    Outcome.DiagnosticNote   = "session_registration=failed; code=" + std::to_string(BackendResultCode);
    return Outcome;
}

} // namespace Frontier::NetworkingSpace
